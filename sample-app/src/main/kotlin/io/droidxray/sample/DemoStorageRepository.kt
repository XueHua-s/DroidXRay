package io.droidxray.sample

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.doublePreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import com.tencent.mmkv.MMKV
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import java.io.File

internal data class DemoStorageSnapshot(
    val accessTokenPresent: Boolean,
    val refreshToken: String,
    val cartItemCount: Int,
    val cartTotalCents: Int,
    val auditEventCount: Int,
    val vipBanner: Boolean,
    val discount: Double,
    val env: String,
)

/**
 * Owns all 4 storage engines for the DroidXRay Hero Demo (native SQLite, registered
 * [SupportSQLiteDatabase], Preferences [DataStore], Tencent [MMKV], [SharedPreferences],
 * and sandbox files).
 */
internal class DemoStorageRepository(
    private val appContext: Context,
) {
    val featureFlagsDataStore: DataStore<Preferences> =
        PreferenceDataStoreFactory.create {
            File(appContext.filesDir, "datastore/$DATASTORE_NAME.preferences_pb").also { file ->
                file.parentFile?.mkdirs()
            }
        }

    private val auditHelper: SupportSQLiteOpenHelper =
        FrameworkSQLiteOpenHelperFactory().create(
            SupportSQLiteOpenHelper.Configuration
                .builder(appContext)
                .name(AUDIT_DB_NAME)
                .callback(AuditOpenHelperCallback())
                .build(),
        )

    val auditDatabase: SupportSQLiteDatabase
        get() = auditHelper.writableDatabase

    val featureFlagsFlow: Flow<Preferences>
        get() = featureFlagsDataStore.data

    fun seedAll() {
        seedMmkvAuthStore()
        seedShopSqlite()
        seedAuditLogSqlite()
        seedFeatureFlagsDataStore()
        seedSharedPreferences()
        seedSandboxConfigFile()
    }

    fun readAccessToken(): String = MMKV.mmkvWithID(MMKV_AUTH_STORE).decodeString(KEY_ACCESS_TOKEN, "").orEmpty()

    fun readRefreshToken(): String = MMKV.mmkvWithID(MMKV_AUTH_STORE).decodeString(KEY_REFRESH_TOKEN, "").orEmpty()

    fun appendAuditEvent(
        action: String,
        detail: String,
    ) {
        val db = auditDatabase
        db.execSQL(
            "INSERT INTO events (action, detail, created_at) VALUES (?, ?, ?)",
            arrayOf<Any>(action, detail, System.currentTimeMillis()),
        )
    }

    fun readSnapshot(): DemoStorageSnapshot {
        val accessToken = readAccessToken()
        val refreshToken = readRefreshToken()
        val (cartCount, cartTotalCents) = readCartSummary()
        val auditCount = readAuditCount()
        val prefs = runBlocking { featureFlagsDataStore.data.first() }
        val vipBanner = prefs[KEY_VIP_BANNER] ?: false
        val discount = prefs[KEY_DISCOUNT] ?: DEFAULT_DISCOUNT
        val env =
            appContext
                .getSharedPreferences(SP_APP_SETTINGS, Context.MODE_PRIVATE)
                .getString(KEY_ENV, DEFAULT_ENV)
                .orEmpty()

        return DemoStorageSnapshot(
            accessTokenPresent = accessToken.isNotBlank(),
            refreshToken = refreshToken,
            cartItemCount = cartCount,
            cartTotalCents = cartTotalCents,
            auditEventCount = auditCount,
            vipBanner = vipBanner,
            discount = discount,
            env = env,
        )
    }

    private fun seedMmkvAuthStore() {
        MMKV.initialize(appContext)
        val authStore = MMKV.mmkvWithID(MMKV_AUTH_STORE)
        authStore.encode(KEY_ACCESS_TOKEN, EXPIRED_ACCESS_TOKEN)
        authStore.encode(KEY_REFRESH_TOKEN, "")
    }

    private fun seedShopSqlite() {
        appContext.openOrCreateDatabase(SHOP_DB_NAME, Context.MODE_PRIVATE, null).use { db: SQLiteDatabase ->
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS users (" +
                    "id INTEGER PRIMARY KEY, email TEXT NOT NULL, tier TEXT NOT NULL)",
            )
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS cart_items (" +
                    "id INTEGER PRIMARY KEY, sku TEXT NOT NULL, name TEXT NOT NULL, " +
                    "qty INTEGER NOT NULL, price_cents INTEGER NOT NULL)",
            )
            db.execSQL("INSERT OR IGNORE INTO users (id, email, tier) VALUES (1, 'dev@droidxray.io', 'STANDARD')")
            db.execSQL(
                "INSERT OR IGNORE INTO cart_items (id, sku, name, qty, price_cents) " +
                    "VALUES (1, 'DXRAY-01', 'DroidXRay Pro License', 1, 4900)",
            )
            db.execSQL(
                "INSERT OR IGNORE INTO cart_items (id, sku, name, qty, price_cents) " +
                    "VALUES (2, 'DXRAY-02', 'USB-C Debug Cable', 2, 1200)",
            )
        }
    }

    private fun seedAuditLogSqlite() {
        val db = auditDatabase
        db.execSQL(
            "INSERT OR IGNORE INTO events (id, action, detail, created_at) " +
                "VALUES (1, 'APP_BOOT', 'DroidXRay Hero Demo initialized', ?)",
            arrayOf<Any>(System.currentTimeMillis()),
        )
    }

    private fun seedFeatureFlagsDataStore() {
        runBlocking {
            featureFlagsDataStore.edit { mutable ->
                if (mutable[KEY_VIP_BANNER] == null) {
                    mutable[KEY_VIP_BANNER] = false
                }
                if (mutable[KEY_DISCOUNT] == null) {
                    mutable[KEY_DISCOUNT] = DEFAULT_DISCOUNT
                }
            }
        }
    }

    private fun seedSharedPreferences() {
        val prefs = appContext.getSharedPreferences(SP_APP_SETTINGS, Context.MODE_PRIVATE)
        if (!prefs.contains(KEY_ENV)) {
            prefs
                .edit()
                .putString(KEY_ENV, DEFAULT_ENV)
                .putBoolean(KEY_DARK_MODE, true)
                .commit()
        }
    }

    private fun seedSandboxConfigFile() {
        val configFile = File(appContext.filesDir, DEMO_CONFIG_FILE)
        if (!configFile.exists()) {
            configFile.writeText(
                """{"app":"DroidXRay Hero Demo","profileEndpoint":"/api/v1/profile","version":"1.0.0"}""",
            )
        }
    }

    private fun readCartSummary(): Pair<Int, Int> =
        appContext.openOrCreateDatabase(SHOP_DB_NAME, Context.MODE_PRIVATE, null).use { db ->
            db.rawQuery("SELECT COALESCE(SUM(qty), 0), COALESCE(SUM(qty * price_cents), 0) FROM cart_items", null).use {
                if (it.moveToFirst()) it.getInt(0) to it.getInt(1) else 0 to 0
            }
        }

    private fun readAuditCount(): Int =
        auditDatabase.query("SELECT COUNT(*) FROM events").use { cursor ->
            if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }

    private class AuditOpenHelperCallback : SupportSQLiteOpenHelper.Callback(1) {
        override fun onCreate(db: SupportSQLiteDatabase) {
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS events (" +
                    "id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, " +
                    "detail TEXT NOT NULL, created_at INTEGER NOT NULL)",
            )
        }

        override fun onUpgrade(
            db: SupportSQLiteDatabase,
            oldVersion: Int,
            newVersion: Int,
        ) = Unit
    }

    companion object {
        const val MMKV_AUTH_STORE: String = "auth_store"
        const val SHOP_DB_NAME: String = "droidxray_shop.db"
        const val AUDIT_DB_NAME: String = "audit_log.db"
        const val DATASTORE_NAME: String = "feature_flags"
        const val SP_APP_SETTINGS: String = "app_settings"
        const val DEMO_CONFIG_FILE: String = "demo_config.json"

        val KEY_VIP_BANNER: Preferences.Key<Boolean> = booleanPreferencesKey("vip_banner")
        val KEY_DISCOUNT: Preferences.Key<Double> = doublePreferencesKey("discount")

        private const val KEY_ACCESS_TOKEN: String = "access_token"
        private const val KEY_REFRESH_TOKEN: String = "refresh_token"
        private const val KEY_ENV: String = "env"
        private const val KEY_DARK_MODE: String = "dark_mode"
        private const val DEFAULT_ENV: String = "staging"
        private const val DEFAULT_DISCOUNT: Double = 0.85
        private const val EXPIRED_ACCESS_TOKEN: String = "eyJhbGciOiJIUzI1NiJ9.expired_token.sig9876"
    }
}
