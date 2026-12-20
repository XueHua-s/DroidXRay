# Library-level R8 rules for :droidmcp AARs (release & debug).
# Shrinks, optimizes, and repackages internal classes under io.droidmcp.internal while keeping
# the 6 frozen public API types (+ kotlin.Metadata), DroidMcpInitializer, and compileOnly bridge
# boundaries intact so AAR size stays comfortably <= 350 KB.
-dontobfuscate
-allowaccessmodification
-keepattributes SourceFile,LineNumberTable,RuntimeVisibleAnnotations,Signature,InnerClasses,EnclosingMethod

# Preserve Kotlin metadata on kept public API classes for Kotlin consumers
-keep class kotlin.Metadata { *; }

# Surgical keeps: the 5 frozen public API types (+ nested Builder) only
-keep public class io.droidmcp.DroidMcp {
    public *;
}
-keep public class io.droidmcp.DroidMcpConfig {
    public *;
}
-keep public class io.droidmcp.DroidMcpConfig$Builder {
    public *;
}
-keep public class io.droidmcp.DroidMcpOkHttp {
    public *;
}
-keep public class io.droidmcp.DroidMcpDataStore {
    public *;
}
-keep public class io.droidmcp.DroidMcpSqlite {
    public *;
}

# Keep App Startup initializer referenced reflectively by AndroidManifest.xml
-keep class io.droidmcp.internal.startup.DroidMcpInitializer {
    public <init>();
    public java.lang.Object create(android.content.Context);
    public java.util.List dependencies();
}

# Prevent R8 from inlining isolated compileOnly bridges into ClassPresenceGate callers
# so barebone hosts without OkHttp/Room/DataStore/MMKV/Compose never fail class verification.
-keep,allowobfuscation class io.droidmcp.internal.probes.network.OkHttpCaptureBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidmcp.internal.probes.sqlite.SupportSqliteBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidmcp.internal.probes.kv.DataStoreKvBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidmcp.internal.probes.kv.MmkvKvBridge {
    <init>(...);
}
-keep,allowobfuscation class io.droidmcp.internal.probes.ui.ComposeSemanticsBridge {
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
