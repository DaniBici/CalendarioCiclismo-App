package app.calendariociclismo.android.notifications

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.graphics.drawable.toBitmap
import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.MainActivity
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.prefs.NotificationCategoryPreference
import app.calendariociclismo.android.util.RegionDetector
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicInteger

/**
 * Servicio FCM. Maneja:
 *  - Nuevo token (`onNewToken`) → lo envía a Supabase.
 *  - Mensaje entrante (`onMessageReceived`) → construye una notificación
 *    con título, cuerpo, deep link y (si hay) imagen adjunta rich.
 *
 * El payload esperado (igual que iOS) incluye:
 *   - `title` / `body` en `notification.*` o `data.*`
 *   - `deepLink` en `data` (ej. "race/abc", "stage/xyz")
 *   - `image` en `data` (opcional, URL de imagen para BigPictureStyle)
 *   - `imageStyle` en `data` (opcional): `thumbnail` en los avisos
 *     automáticos, que llegan solo con datos y llevan el logo de la carrera
 *     como icono grande, sin ampliarlo al desplegar.
 */
class CCFirebaseMessagingService : FirebaseMessagingService() {

    private val TAG = "CCFirebaseMsgSvc"
    private val scope = CoroutineScope(Dispatchers.IO)

    override fun onNewToken(token: String) {
        Log.i(TAG, "Nuevo token FCM recibido: ${token.take(12)}…")
        val app = applicationContext as? CalendarioCiclismoApp ?: return
        scope.launch {
            runCatching {
                app.preferences.setPushToken(token)
                if (app.preferences.snapshotPushEnabled()) {
                    app.supabaseService.upsertPushToken(
                        token,
                        isActive = true,
                        region = RegionDetector.suggestedRegion().name,
                        countryGroup = RegionDetector.detectedCountryGroup(),
                        language = app.preferences.snapshotAppLocale().tag,
                        categories = NotificationCategoryPreference.toRawList(
                            app.preferences.snapshotNotificationCategories()
                        ),
                    )
                }
            }.onFailure { Log.w(TAG, "Error al registrar nuevo token: ${it.message}") }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title
            ?: message.data["title"]
            ?: getString(R.string.app_name)
        val body = message.notification?.body
            ?: message.data["body"]
            ?: ""
        val deepLink = message.data["deepLink"] ?: message.data["deep_link"]
        val imageUrl = message.data["image"] ?: message.notification?.imageUrl?.toString()
        val thumbnailOnly = message.data["imageStyle"] == "thumbnail"

        scope.launch {
            val bitmap = imageUrl?.let { loadBitmap(it) }
            showNotification(title, body, deepLink, bitmap, thumbnailOnly)
        }
    }

    private suspend fun loadBitmap(url: String): Bitmap? {
        return runCatching {
            loadNotificationBitmap(applicationContext, url)
        }.onFailure { Log.w(TAG, "Error cargando imagen: ${it.message}") }.getOrNull()
    }

    private fun showNotification(
        title: String,
        body: String,
        deepLink: String?,
        bigPicture: Bitmap?,
        thumbnailOnly: Boolean,
    ) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            if (!deepLink.isNullOrEmpty()) {
                putExtra(MainActivity.EXTRA_DEEP_LINK, deepLink)
            }
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pending = PendingIntent.getActivity(this, nextRequestCode(), intent, flags)

        val builder = NotificationCompat.Builder(this, NotificationChannels.CHANNEL_RACES)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(getColor(R.color.notification_accent))
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pending)

        if (bigPicture != null && thumbnailOnly) {
            builder
                .setLargeIcon(squareThumbnail(bigPicture))
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        } else if (bigPicture != null) {
            builder
                .setLargeIcon(bigPicture)
                .setStyle(
                    NotificationCompat.BigPictureStyle()
                        .bigPicture(bigPicture)
                        .bigLargeIcon(null as Bitmap?)
                        .setSummaryText(body)
                )
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
        }

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(nextNotificationId(), builder.build())
    }

    /** Logo centrado en un cuadrado transparente de 256 px: el icono grande no se recorta. */
    private fun squareThumbnail(source: Bitmap): Bitmap {
        val side = maxOf(source.width, source.height)
        val square = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888)
        Canvas(square).drawBitmap(source, (side - source.width) / 2f, (side - source.height) / 2f, null)
        return if (side > 256) Bitmap.createScaledBitmap(square, 256, 256, true) else square
    }

    companion object {
        private val requestCodeSeq = AtomicInteger(1000)
        private val notificationIdSeq = AtomicInteger(2000)
        fun nextRequestCode(): Int = requestCodeSeq.incrementAndGet()
        fun nextNotificationId(): Int = notificationIdSeq.incrementAndGet()
    }
}
