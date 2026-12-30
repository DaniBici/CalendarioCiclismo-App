package app.calendariociclismo.android.ui.cyclocross

import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.stage.SectionCard
import app.calendariociclismo.android.ui.stage.SectionTitle
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.util.LocaleHolder
import androidx.compose.ui.text.font.FontWeight
import coil3.compose.AsyncImage

// El mapa llena siempre el ancho disponible a su proporción natural, sin
// topes de altura que generen bandas vacías horizontales o verticales.
@Composable
fun CxMapPreview(url: String) {
    var expanded by remember(url) { mutableStateOf(false) }
    var attempt by remember(url) { mutableIntStateOf(0) }
    var failed by remember(url, attempt) { mutableStateOf(false) }
    var aspectRatio by remember(url, attempt) { mutableStateOf<Float?>(null) }
    val uri = LocalUriHandler.current
    val label = stringResource(R.string.asset_map)

    @Composable
    fun MapImage(
        modifier: Modifier,
        contentScale: ContentScale = ContentScale.Fit,
        onAspectRatio: ((Float) -> Unit)? = null,
    ) {
        key(url, attempt) {
            AsyncImage(
                model = url,
                contentDescription = label,
                contentScale = contentScale,
                modifier = modifier,
                onSuccess = { state ->
                    val size = state.painter.intrinsicSize
                    if (size.width > 0f && size.height > 0f && size.width.isFinite() && size.height.isFinite()) {
                        onAspectRatio?.invoke(size.width / size.height)
                    }
                },
                onError = { failed = true },
            )
        }
    }

    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            // Mismo titular que Horarios, con acción «Ampliar ↗» en accentText (como «Ver ↗»).
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                SectionTitle(label)
                if (!failed) {
                    val expandLabel = LocaleHolder.t("Ampliar mapa", "Expand map")
                    Text(
                        text = LocaleHolder.t("Ampliar ↗", "Expand ↗"),
                        style = CCText.S12,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.accentText,
                        modifier = Modifier
                            .heightIn(min = 32.dp)
                            .clickable(role = Role.Button) { expanded = true }
                            .semantics { contentDescription = expandLabel }
                            .padding(horizontal = 6.dp, vertical = 6.dp),
                    )
                }
            }
            if (failed) {
                Text(LocaleHolder.t("No se ha podido cargar el mapa.", "The map could not be loaded."),
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { attempt++ }) { Text(stringResource(R.string.cx_retry)) }
                    OutlinedButton(onClick = { uri.openUri(url) }) { Text(LocaleHolder.t("Abrir mapa", "Open map")) }
                }
            } else {
                val ratio = aspectRatio
                Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    if (ratio == null) {
                        Box(modifier = Modifier.fillMaxWidth().height(180.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                    MapImage(
                        modifier = Modifier
                            .fillMaxWidth()
                            .then(if (ratio != null) Modifier.aspectRatio(ratio).background(Color.White).clickable(role = Role.Button, onClickLabel = LocaleHolder.t("Ampliar mapa", "Expand map")) { expanded = true } else Modifier),
                        contentScale = ContentScale.FillWidth,
                        onAspectRatio = { aspectRatio = it },
                    )
                }
            }
        }
    }
    if (expanded) {
        var scale by remember(url) { mutableFloatStateOf(1f) }
        var offset by remember(url) { mutableStateOf(Offset.Zero) }
        Dialog(onDismissRequest = { expanded = false }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding()) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    TextButton(onClick = { uri.openUri(url) }) { Text(LocaleHolder.t("Abrir mapa", "Open map")) }
                    TextButton(onClick = { expanded = false }) { Text(stringResource(R.string.action_close)) }
                }
                // Pellizco y, como alternativa de un dedo, doble toque para
                // acercar o volver al tamaño inicial; TalkBack tiene además
                // las acciones Acercar, Alejar y Restablecer.
                val zoomIn = LocaleHolder.t("Acercar", "Zoom in")
                val zoomOut = LocaleHolder.t("Alejar", "Zoom out")
                val reset = LocaleHolder.t("Restablecer", "Reset")
                Box(Modifier.weight(1f).fillMaxWidth().background(Color.White)
                    .pointerInput(url) {
                        detectTransformGestures { _, pan, zoom, _ ->
                            scale = (scale * zoom).coerceIn(1f, 8f)
                            offset = if (scale == 1f) Offset.Zero else offset + pan
                        }
                    }
                    .pointerInput(url) {
                        detectTapGestures(onDoubleTap = {
                            if (scale > 1f) { scale = 1f; offset = Offset.Zero } else scale = 2.5f
                        })
                    }
                    .semantics {
                        contentDescription = label
                        customActions = listOf(
                            CustomAccessibilityAction(zoomIn) { scale = (scale * 1.5f).coerceAtMost(8f); true },
                            CustomAccessibilityAction(zoomOut) {
                                scale = (scale / 1.5f).coerceAtLeast(1f)
                                if (scale == 1f) offset = Offset.Zero
                                true
                            },
                            CustomAccessibilityAction(reset) { scale = 1f; offset = Offset.Zero; true },
                        )
                    }, contentAlignment = Alignment.Center) {
                    MapImage(Modifier.fillMaxSize().graphicsLayer {
                        scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y
                    })
                }
            }
        }
    }
}
