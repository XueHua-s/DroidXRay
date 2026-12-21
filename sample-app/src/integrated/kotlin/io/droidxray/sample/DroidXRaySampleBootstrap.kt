package io.droidxray.sample

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.sqlite.db.SupportSQLiteDatabase
import io.droidxray.DroidXRay
import io.droidxray.DroidXRayDataStore
import io.droidxray.DroidXRayOkHttp
import io.droidxray.DroidXRaySqlite
import okhttp3.OkHttpClient

internal object DroidXRaySampleBootstrap {
    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun initialize(
        context: Context,
        actions: DemoToolActions,
    ): String {
        DroidXRay.configure {
            port = 18080
            allowLanAccess = false
            redactHeaders("Authorization", "X-Api-Key")
            redactJsonKeys("password", "access_token")
        }
        DroidXRay.registerCustomTool(
            name = "sample_ping",
            description = "Returns sample app health status.",
        ) {
            """{"status":"ok"}"""
        }
        DroidXRay.registerCustomTool(
            name = "demo_trigger_login",
            description = "Triggers Hero Demo POST /api/v1/login and GET /api/v1/profile.",
        ) {
            actions.triggerLoginAndProfile()
        }
        DroidXRay.registerCustomTool(
            name = "demo_trigger_checkout_500",
            description = "Triggers Hero Demo POST /api/v1/checkout (500 until mocked).",
        ) {
            actions.triggerCheckout500()
        }
        DroidXRay.registerCustomTool(
            name = "demo_run_stress_burst",
            description = "Runs 50 concurrent 200 KB OkHttp requests plus SQLite writes and returns heap stats.",
        ) {
            actions.runStressBurst()
        }
        return statusSummary()
    }

    fun statusSummary(): String = "DroidXRay integrated (running=${DroidXRay.isRunning}, port=${DroidXRay.activePort})"

    fun attachOkHttp(builder: OkHttpClient.Builder): OkHttpClient.Builder = builder.addInterceptor(DroidXRayOkHttp.interceptor())

    fun registerDataStore(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        DroidXRayDataStore.register(name, dataStore)
    }

    fun registerSqlite(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        DroidXRaySqlite.register(name, database)
    }
}
