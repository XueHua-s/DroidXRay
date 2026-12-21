# Erase Unit (void)-returning no-op registration and configuration calls in Release.
# Never apply -assumenosideeffects to value-returning methods (interceptor/isRunning/activePort);
# R8 inlines their trivial constant returns safely.
-assumenosideeffects class io.droidxray.DroidXRay {
    public void configure(kotlin.jvm.functions.Function1);
    public void start(android.content.Context);
    public void stop();
    public void registerCustomTool(...);
    public static void registerCustomTool$default(...);
}
-assumenosideeffects class io.droidxray.DroidXRayDataStore {
    public void register(...);
    public void unregister(...);
}
-assumenosideeffects class io.droidxray.DroidXRaySqlite {
    public void register(...);
    public void unregister(...);
}

# Suppress R8 warnings when host does not include optional compileOnly libraries
-dontwarn okhttp3.**
-dontwarn androidx.datastore.**
-dontwarn androidx.sqlite.**
