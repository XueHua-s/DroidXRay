package io.droidmcp.internal

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Handler
import android.os.Looper
import io.droidmcp.DroidMcpConfig
import io.droidmcp.internal.console.ConsoleDbDownloadHandler
import io.droidmcp.internal.probes.files.SandboxRootsProvider
import io.droidmcp.internal.probes.kv.KvProbeModule
import io.droidmcp.internal.probes.overview.AppOverviewSnapshot
import io.droidmcp.internal.probes.overview.AppOverviewTool
import io.droidmcp.internal.probes.overview.OverviewRuntimeState
import io.droidmcp.internal.probes.sqlite.SqliteProbeModule
import io.droidmcp.internal.probes.ui.UiProbeModule
import io.droidmcp.internal.server.ConsoleAssetSource
import io.droidmcp.internal.startup.DroidMcpRuntimeEngine
import io.droidmcp.internal.startup.ForegroundActivityTracker
import io.droidmcp.internal.util.SafeCatcher
import java.io.File

/**
 * Process-wide singleton backing the public `io.droidmcp.*` facades and `DroidMcpInitializer`.
 * Intentionally references zero `compileOnly` third-party types to preserve classpath isolation.
 */
internal object DroidMcpRuntime {
    @Volatile
    private var boundApplication: Application? = null

    private val foregroundTracker: ForegroundActivityTracker =
        ForegroundActivityTracker(
            onForegroundReturn = { engine.onForegroundReturn() },
        )

    private val engine: DroidMcpRuntimeEngine =
        DroidMcpRuntimeEngine(
            foregroundActivityNameProvider = { foregroundTracker.currentActivityName() },
        )

    val isRunning: Boolean
        get() = engine.isRunning

    val activePort: Int
        get() = engine.activePort

    fun configure(config: DroidMcpConfig) {
        engine.configure(config)
    }

    internal fun scheduleAutoStart(context: Context) {
        val appContext = context.applicationContext ?: context
        attachLifecycleTracker(appContext)
        val env = AndroidRuntimeEnvironment(appContext) { foregroundTracker.currentActivity() }
        engine.scheduleAutoStart(
            environment = env,
            postEndOfFrame = { task ->
                Handler(Looper.getMainLooper()).post(task)
            },
        )
    }

    fun start(context: Context) {
        val appContext = context.applicationContext ?: context
        attachLifecycleTracker(appContext)
        engine.start(AndroidRuntimeEnvironment(appContext) { foregroundTracker.currentActivity() })
    }

    fun stop() {
        val app = boundApplication
        boundApplication = null
        if (app != null) {
            foregroundTracker.unregister(app)
        }
        engine.stop()
    }

    fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String,
        handler: suspend (argumentsJson: String) -> String,
    ) {
        engine.registerCustomTool(
            name = name,
            description = description,
            inputJsonSchema = inputJsonSchema,
            handler = handler,
        )
    }

    fun resolveOkHttpInterceptor(): Any? = engine.resolveOkHttpInterceptor()

    fun registerDataStore(
        name: String,
        dataStore: Any,
    ) {
        engine.registerDataStore(name, dataStore)
    }

    fun unregisterDataStore(name: String) {
        engine.unregisterDataStore(name)
    }

    fun registerSqliteDatabase(
        name: String,
        database: Any,
    ) {
        engine.registerSqliteDatabase(name, database)
    }

    fun unregisterSqliteDatabase(name: String) {
        engine.unregisterSqliteDatabase(name)
    }

    private fun attachLifecycleTracker(appContext: Context) {
        val app = appContext as? Application ?: return
        boundApplication = app
        foregroundTracker.register(app)
    }

    private class AndroidRuntimeEnvironment(
        private val appContext: Context,
        private val foregroundActivityProvider: () -> Activity?,
    ) : DroidMcpRuntimeEngine.RuntimeEnvironment {
        override val cacheDir: File
            get() = appContext.cacheDir

        override val assetSource: ConsoleAssetSource =
            ConsoleAssetSource { assetPath ->
                SafeCatcher.runIsolatedOrNull { appContext.assets.open(assetPath) }
            }

        override val sandboxRootsProvider: SandboxRootsProvider =
            SandboxRootsProvider.fromContext(appContext)

        override val databaseFileResolver: (String) -> File? = { dbName ->
            ConsoleDbDownloadHandler.resolveAndroidDatabaseFile(appContext, dbName)
        }

        override fun createSqliteProbeModule(registeredDatabasesProvider: () -> Map<String, Any>): SqliteProbeModule =
            SqliteProbeModule(appContext, registeredDatabasesProvider)

        override fun createKvProbeModule(registeredDataStoresProvider: () -> Map<String, Any>): KvProbeModule =
            KvProbeModule(appContext, registeredDataStoresProvider)

        override fun createUiProbeModule(): UiProbeModule = UiProbeModule(foregroundActivityProvider)

        override fun collectOverview(state: OverviewRuntimeState): AppOverviewSnapshot =
            AppOverviewTool.collectAndroidSnapshot(appContext, state)
    }
}
