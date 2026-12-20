package io.droidmcp.sample

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.sqlite.db.SupportSQLiteDatabase
import io.droidmcp.DroidMcp
import io.droidmcp.DroidMcpDataStore
import io.droidmcp.DroidMcpOkHttp
import io.droidmcp.DroidMcpSqlite
import okhttp3.OkHttpClient

internal object DroidMcpSampleBootstrap {
    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun initialize(
        context: Context,
        actions: DemoToolActions,
    ): String {
        DroidMcp.configure {
            port = 18080
            allowLanAccess = false
            redactHeaders("Authorization", "X-Api-Key")
            redactJsonKeys("password", "access_token")
        }
        DroidMcp.registerCustomTool(
            name = "sample_ping",
            description = "Returns sample app health status.",
        ) {
            """{"status":"ok"}"""
        }
        DroidMcp.registerCustomTool(
            name = "demo_trigger_login",
            description = "Triggers Hero Demo POST /api/v1/login and GET /api/v1/profile.",
        ) {
            actions.triggerLoginAndProfile()
        }
        DroidMcp.registerCustomTool(
            name = "demo_trigger_checkout_500",
            description = "Triggers Hero Demo POST /api/v1/checkout (500 until mocked).",
        ) {
            actions.triggerCheckout500()
        }
        DroidMcp.registerCustomTool(
            name = "demo_run_stress_burst",
            description = "Runs 50 concurrent 200 KB OkHttp requests plus SQLite writes and returns heap stats.",
        ) {
            actions.runStressBurst()
        }
        return statusSummary()
    }

    fun statusSummary(): String = "DroidMCP integrated (running=${DroidMcp.isRunning}, port=${DroidMcp.activePort})"

    fun attachOkHttp(builder: OkHttpClient.Builder): OkHttpClient.Builder = builder.addInterceptor(DroidMcpOkHttp.interceptor())

    fun registerDataStore(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        DroidMcpDataStore.register(name, dataStore)
    }

    fun registerSqlite(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        DroidMcpSqlite.register(name, database)
    }
}
