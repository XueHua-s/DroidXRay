package io.droidxray.sample

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.sqlite.db.SupportSQLiteDatabase
import okhttp3.OkHttpClient

internal object DroidXRaySampleBootstrap {
    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun initialize(
        context: Context,
        actions: DemoToolActions,
    ): String = statusSummary()

    fun statusSummary(): String = "DroidXRay baseline (running=false, port=-1)"

    fun attachOkHttp(builder: OkHttpClient.Builder): OkHttpClient.Builder = builder

    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun registerDataStore(
        name: String,
        dataStore: DataStore<Preferences>,
    ) = Unit

    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun registerSqlite(
        name: String,
        database: SupportSQLiteDatabase,
    ) = Unit
}
