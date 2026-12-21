package io.droidxray.sample

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

internal data class DemoUiFeedback(
    val runtimeStatus: String = "",
    val loginStatus: String = "Tap Login & Load Profile to reproduce 401 TOKEN_EXPIRED",
    val loginSucceeded: Boolean = false,
    val checkoutStatus: String = "Tap Checkout to reproduce upstream 500",
    val checkoutSucceeded: Boolean = false,
    val stressStatus: String = "Idle",
)

/**
 * Coordinates the Hero Demo loopback backend, OkHttp client, 4-engine storage repository,
 * and DroidXRay custom tool hooks.
 */
internal class DemoAppController private constructor(
    appContext: Context,
) : DemoToolActions {
    val storage: DemoStorageRepository = DemoStorageRepository(appContext)
    private val backend: DemoBackendServer = DemoBackendServer()
    private val okHttpClient: OkHttpClient
    private val feedbackState = MutableStateFlow(DemoUiFeedback())

    val feedback: StateFlow<DemoUiFeedback> = feedbackState

    init {
        storage.seedAll()
        backend.start()
        val runtimeStatus = DroidXRaySampleBootstrap.initialize(appContext, this)
        DroidXRaySampleBootstrap.registerDataStore(
            DemoStorageRepository.DATASTORE_NAME,
            storage.featureFlagsDataStore,
        )
        DroidXRaySampleBootstrap.registerSqlite(
            DemoStorageRepository.AUDIT_DB_NAME,
            storage.auditDatabase,
        )
        val builder =
            OkHttpClient
                .Builder()
                .connectTimeout(5, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.SECONDS)
        DroidXRaySampleBootstrap.attachOkHttp(builder)
        okHttpClient = builder.build()
        feedbackState.value = feedbackState.value.copy(runtimeStatus = runtimeStatus)
    }

    override fun triggerLoginAndProfile(): String {
        val loginPayload =
            JSONObject()
                .put("username", "dev@droidxray.io")
                .put("password", "mySecretPassword")
                .toString()
        val loginCode = executePostJson("${backend.baseUrl}/api/v1/login", loginPayload).first
        val accessToken = storage.readAccessToken()
        val refreshToken = storage.readRefreshToken()
        val profileRequest =
            Request
                .Builder()
                .url("${backend.baseUrl}/api/v1/profile")
                .header("Authorization", "Bearer $accessToken")
                .header("X-Refresh-Token", refreshToken)
                .get()
                .build()
        val (profileCode, profileBody) = executeRequest(profileRequest)
        val ok = profileCode in 200..299
        storage.appendAuditEvent("LOGIN_PROFILE", "login=$loginCode profile=$profileCode")
        feedbackState.value =
            feedbackState.value.copy(
                loginStatus = "HTTP $profileCode: $profileBody",
                loginSucceeded = ok,
            )
        return JSONObject()
            .put("loginStatus", loginCode)
            .put("profileStatus", profileCode)
            .put("profileBody", profileBody)
            .put("refreshTokenPresent", refreshToken.isNotBlank())
            .put("success", ok)
            .toString()
    }

    override fun triggerCheckout500(): String {
        val snapshot = storage.readSnapshot()
        val body =
            JSONObject()
                .put("cartItemCount", snapshot.cartItemCount)
                .put("cartTotalCents", snapshot.cartTotalCents)
                .toString()
        val (statusCode, responseBody) = executePostJson("${backend.baseUrl}/api/v1/checkout", body)
        val ok = statusCode in 200..299
        storage.appendAuditEvent("CHECKOUT", "status=$statusCode")
        val checkoutMsg =
            if (ok) {
                "Order Success (HTTP $statusCode): $responseBody"
            } else {
                "HTTP $statusCode: $responseBody"
            }
        feedbackState.value =
            feedbackState.value.copy(
                checkoutStatus = checkoutMsg,
                checkoutSucceeded = ok,
            )
        return JSONObject()
            .put("statusCode", statusCode)
            .put("body", responseBody)
            .put("orderSuccess", ok)
            .toString()
    }

    override fun runStressBurst(): String {
        val startMs = System.currentTimeMillis()
        val pool = Executors.newFixedThreadPool(STRESS_CONCURRENCY)
        val okCount = AtomicInteger(0)
        val sqliteWrites = AtomicInteger(0)
        try {
            val tasks =
                (1..STRESS_TOTAL_REQUESTS).map { idx ->
                    Callable {
                        val req =
                            Request
                                .Builder()
                                .url("${backend.baseUrl}/api/v1/stress?seq=$idx")
                                .get()
                                .build()
                        val (code, body) = executeRequest(req)
                        if (code == 200 && body.length >= 100_000) {
                            okCount.incrementAndGet()
                        }
                        storage.appendAuditEvent("STRESS_$idx", "http=$code bytes=${body.length}")
                        sqliteWrites.incrementAndGet()
                    }
                }
            pool.invokeAll(tasks)
        } finally {
            pool.shutdown()
        }
        val elapsedMs = (System.currentTimeMillis() - startMs).coerceAtLeast(1L)
        val rt = Runtime.getRuntime()
        val heapUsed = (rt.totalMemory() - rt.freeMemory()).coerceAtLeast(0L)
        val summary = "Stress: ${okCount.get()}/$STRESS_TOTAL_REQUESTS OK in ${elapsedMs}ms"
        feedbackState.value = feedbackState.value.copy(stressStatus = summary)
        return JSONObject()
            .put("totalRequests", STRESS_TOTAL_REQUESTS)
            .put("succeededRequests", okCount.get())
            .put("sqliteWrites", sqliteWrites.get())
            .put("elapsedMs", elapsedMs)
            .put("heapUsedBytes", heapUsed)
            .put("heapMaxBytes", rt.maxMemory())
            .toString()
    }

    private fun executePostJson(
        url: String,
        jsonBody: String,
    ): Pair<Int, String> {
        val req =
            Request
                .Builder()
                .url(url)
                .post(jsonBody.toRequestBody(JSON_MEDIA_TYPE))
                .build()
        return executeRequest(req)
    }

    private fun executeRequest(request: Request): Pair<Int, String> =
        try {
            okHttpClient.newCall(request).execute().use { response ->
                response.code to response.body?.string().orEmpty()
            }
        } catch (ioe: IOException) {
            -1 to (ioe.message ?: "IOException")
        }

    companion object {
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
        private const val STRESS_TOTAL_REQUESTS: Int = 50
        private const val STRESS_CONCURRENCY: Int = 10

        @Volatile
        private var instance: DemoAppController? = null

        fun getInstance(context: Context): DemoAppController =
            instance ?: synchronized(this) {
                instance ?: DemoAppController(context.applicationContext).also { instance = it }
            }
    }
}
