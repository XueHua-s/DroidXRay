# Library-level R8 rules for the published :droidmcp release AAR.
# Keeps internal names unobfuscated for readable debug Logcat traces while letting R8
# shrink, optimize, and strip internal kotlin.Metadata.
-dontobfuscate
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod
-keepparameternames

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

# Suppress warnings for JVM 17 invokedynamic (desugared by consumer D8) and compileOnly libs
-dontwarn java.lang.invoke.StringConcatFactory
-dontwarn okhttp3.**
-dontwarn androidx.datastore.**
-dontwarn androidx.sqlite.**
-dontwarn androidx.compose.ui.**
-dontwarn com.tencent.mmkv.**
