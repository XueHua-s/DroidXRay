# Library-level R8 rules for :droidxray AARs (release & debug).
# Shrinks, optimizes, and repackages internal-only classes under io.droidxray.internal.r8 while
# preserving the 6 frozen public API types (+ kotlin.Metadata),
# DroidXRayInitializer, and compileOnly bridge isolation so AAR size keeps comfortable headroom.
# Global -keepparameternames and global SourceFile/LineNumberTable/Signature/InnerClasses rules
# are omitted here so internal obfuscated classes carry minimal metadata bloat.
-repackageclasses 'io.droidxray.internal.r8'
-allowaccessmodification
-keepattributes *Annotation*

# Preserve Kotlin metadata on kept public API classes for Kotlin consumers
-keep class kotlin.Metadata { *; }

# Surgical keeps: the 5 frozen public API types (+ nested Builder) only
-keep public class io.droidxray.DroidXRay {
    public *;
}
-keep public class io.droidxray.DroidXRayConfig {
    public *;
}
-keep public class io.droidxray.DroidXRayConfig$Builder {
    public *;
}
-keep public class io.droidxray.DroidXRayOkHttp {
    public *;
}
-keep public class io.droidxray.DroidXRayDataStore {
    public *;
}
-keep public class io.droidxray.DroidXRaySqlite {
    public *;
}

# Keep App Startup initializer referenced reflectively by AndroidManifest.xml
-keep class io.droidxray.internal.startup.DroidXRayInitializer {
    public <init>();
    public java.lang.Object create(android.content.Context);
    public java.util.List dependencies();
}

# Prevent R8 from inlining isolated compileOnly bridges into ClassPresenceGate callers
# so barebone hosts without OkHttp/Room/DataStore/MMKV/Compose never fail class verification.
# OkHttpStreamPeeker is referenced solely by OkHttpCaptureBridge and remains isolated behind it.
-keep,allowobfuscation class io.droidxray.internal.probes.network.OkHttpCaptureBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidxray.internal.probes.sqlite.SupportSqliteBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidxray.internal.probes.kv.DataStoreKvBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidxray.internal.probes.kv.MmkvKvBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidxray.internal.probes.ui.ComposeSemanticsBridge {
    public *;
    *** captureComposeChildren*(...);
}

# Suppress warnings for JVM 17 invokedynamic (desugared by consumer D8) and compileOnly libs
-dontwarn java.lang.invoke.StringConcatFactory
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn androidx.datastore.**
-dontwarn androidx.sqlite.**
-dontwarn androidx.compose.ui.**
-dontwarn com.tencent.mmkv.**
-dontwarn kotlinx.coroutines.**
