# Keep App Startup initializer discovered via AndroidManifest.xml reflection
-keep class io.droidxray.internal.startup.DroidXRayInitializer { *; }

# Keep optional compileOnly bridge entry points only when referenced by the host
-keepclassmembers class io.droidxray.DroidXRayOkHttp {
    public okhttp3.Interceptor interceptor();
}
-keepclassmembers class io.droidxray.DroidXRayDataStore {
    public void register(java.lang.String, androidx.datastore.core.DataStore);
    public void unregister(java.lang.String);
}
-keepclassmembers class io.droidxray.DroidXRaySqlite {
    public void register(java.lang.String, androidx.sqlite.db.SupportSQLiteDatabase);
    public void unregister(java.lang.String);
}

# Suppress R8 warnings for absent optional compileOnly host dependencies
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn androidx.datastore.**
-dontwarn androidx.sqlite.**
-dontwarn androidx.compose.ui.**
-dontwarn com.tencent.mmkv.**
-dontwarn kotlinx.coroutines.**
