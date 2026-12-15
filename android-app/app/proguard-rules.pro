# Proguard rules for release builds.

# Kotlinx Serialization — preservar clases anotadas con @Serializable.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keep,includedescriptorclasses class app.calendariociclismo.android.**$$serializer { *; }
-keepclassmembers class app.calendariociclismo.android.** {
    *** Companion;
}
-keepclasseswithmembers class app.calendariociclismo.android.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Coroutines
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}

# Ktor, Room, Firebase Messaging y Supabase no llevan reglas -keep propias:
# Ktor y Room traen las suyas en el AAR (ktor.pro conserva el engine que
# carga ServiceLoader), el servicio de FCM se conserva por el manifiesto y
# Supabase solo usa reflexión en los filtros por referencia a propiedad
# (getSerialName), que la app no usa. Un -keep de paquete completo impide a R8
# optimizar y ofuscar esas librerías (requisito de Play de optimización de
# DEX, 15-02-2027).
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn io.ktor.**
-dontwarn io.github.jan.supabase.**

# Coil 3 — coil-network-okhttp registra su fetcher por ServiceLoader
# (META-INF/services/coil3.util.FetcherServiceLoaderTarget).
-keep class * implements coil3.util.FetcherServiceLoaderTarget { <init>(); }
-keep class * implements coil3.util.DecoderServiceLoaderTarget { <init>(); }
-dontwarn coil3.**

# Clases que las librerías crean por reflexión con el constructor vacío. En el
# modo completo de R8, un -keep de clase sin miembros no conserva <init>: sin
# estas reglas WorkManager no crea OverwritingInputMerger y falla todo trabajo
# puntual («Could not create Input Merger»: refresco del widget, descarga
# offline), y Firebase no instancia sus registradores.
-keep class * extends androidx.work.InputMerger { <init>(); }
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }

# SLF4J — la implementación estática no está presente en Android (usa Logcat).
-dontwarn org.slf4j.impl.StaticLoggerBinder

# Conservar números de línea en stack traces de release para facilitar debugging.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
