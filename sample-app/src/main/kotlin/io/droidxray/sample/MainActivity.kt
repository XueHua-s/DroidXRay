@file:Suppress("ktlint:standard:function-naming", "FunctionNaming")

package io.droidxray.sample

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val controller = DemoAppController.getInstance(applicationContext)
        setContent {
            DemoHeroScreen(controller = controller)
        }
    }
}

@Composable
private fun DemoHeroScreen(controller: DemoAppController) {
    val feedback by controller.feedback.collectAsState()
    val dataStorePrefs by controller.storage.featureFlagsFlow.collectAsState(initial = null)
    var snapshot by remember { mutableStateOf(controller.storage.readSnapshot()) }
    var runtimeStatus by remember { mutableStateOf(DroidXRaySampleBootstrap.statusSummary()) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(dataStorePrefs) {
        snapshot = withContext(Dispatchers.IO) { controller.storage.readSnapshot() }
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(POLL_INTERVAL_MS)
            snapshot = withContext(Dispatchers.IO) { controller.storage.readSnapshot() }
            runtimeStatus = DroidXRaySampleBootstrap.statusSummary()
        }
    }

    Column(
        modifier =
            Modifier
                .fillMaxSize()
                .background(BG_PRIMARY)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        HeaderSection(runtimeStatus = runtimeStatus, vipBanner = snapshot.vipBanner)

        ActionCard(
            title = "1. Hero Login (401 TOKEN_EXPIRED + MMKV)",
            detail =
                "MMKV auth_store.refresh_token = " +
                    if (snapshot.refreshToken.isBlank()) "<EMPTY>" else snapshot.refreshToken,
            status = feedback.loginStatus,
            statusColor = if (feedback.loginSucceeded) ACCENT_GREEN else ACCENT_RED,
            buttonLabel = "Login & Load Profile",
            buttonTag = "btn_login",
            onClick = {
                scope.launch(Dispatchers.IO) {
                    controller.triggerLoginAndProfile()
                    snapshot = controller.storage.readSnapshot()
                }
            },
        )

        ActionCard(
            title = "2. Checkout (500 -> Live Mock Recovery)",
            detail = "POST /api/v1/checkout (inject 200 OK via network_upsert_mock_rule)",
            status = feedback.checkoutStatus,
            statusColor = if (feedback.checkoutSucceeded) ACCENT_GREEN else ACCENT_AMBER,
            buttonLabel = "Checkout (500 -> Mock)",
            buttonTag = "btn_checkout_500",
            onClick = {
                scope.launch(Dispatchers.IO) {
                    controller.triggerCheckout500()
                    snapshot = controller.storage.readSnapshot()
                }
            },
        )

        LiveStorageCard(snapshot = snapshot, stressStatus = feedback.stressStatus)
    }
}

@Composable
private fun HeaderSection(
    runtimeStatus: String,
    vipBanner: Boolean,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        BasicText(
            text = "DroidXRay Hero Demo",
            style = TextStyle(color = TEXT_PRIMARY, fontSize = 22.sp, fontWeight = FontWeight.Bold),
            modifier = Modifier.testTag("hero_title"),
        )
        BasicText(
            text = runtimeStatus,
            style = TextStyle(color = TEXT_MUTED, fontSize = 12.sp),
            modifier = Modifier.testTag("runtime_status"),
        )
        if (vipBanner) {
            Box(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF1F3B2C), RoundedCornerShape(8.dp))
                        .border(1.dp, ACCENT_GREEN, RoundedCornerShape(8.dp))
                        .padding(10.dp)
                        .testTag("vip_banner_badge"),
            ) {
                BasicText(
                    text = "VIP BANNER ACTIVE (DataStore feature_flags.vip_banner = true)",
                    style = TextStyle(color = ACCENT_GREEN, fontSize = 13.sp, fontWeight = FontWeight.SemiBold),
                )
            }
        }
    }
}

@Composable
private fun ActionCard(
    title: String,
    detail: String,
    status: String,
    statusColor: Color,
    buttonLabel: String,
    buttonTag: String,
    onClick: () -> Unit,
) {
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .background(BG_CARD, RoundedCornerShape(10.dp))
                .border(1.dp, BORDER_SUBTLE, RoundedCornerShape(10.dp))
                .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        BasicText(
            text = title,
            style = TextStyle(color = TEXT_PRIMARY, fontSize = 15.sp, fontWeight = FontWeight.SemiBold),
        )
        BasicText(text = detail, style = TextStyle(color = TEXT_MUTED, fontSize = 12.sp))
        BasicText(text = status, style = TextStyle(color = statusColor, fontSize = 12.sp))
        Spacer(modifier = Modifier.height(2.dp))
        Box(
            modifier =
                Modifier
                    .background(ACCENT_BLUE, RoundedCornerShape(8.dp))
                    .clickable(onClick = onClick)
                    .padding(horizontal = 16.dp, vertical = 10.dp)
                    .testTag(buttonTag),
        ) {
            BasicText(
                text = buttonLabel,
                style = TextStyle(color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Medium),
            )
        }
    }
}

@Composable
private fun LiveStorageCard(
    snapshot: DemoStorageSnapshot,
    stressStatus: String,
) {
    val totalFormatted = String.format(Locale.US, "$%.2f", snapshot.cartTotalCents / 100.0)
    val discountFormatted = String.format(Locale.US, "%.2f", snapshot.discount)
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .background(BG_CARD, RoundedCornerShape(10.dp))
                .border(1.dp, BORDER_SUBTLE, RoundedCornerShape(10.dp))
                .padding(14.dp)
                .testTag("live_storage_card"),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        BasicText(
            text = "3. Live Storage -> Compose UI Sync",
            style = TextStyle(color = TEXT_PRIMARY, fontSize = 15.sp, fontWeight = FontWeight.SemiBold),
        )
        StorageRow("SQLite cart_items", "${snapshot.cartItemCount} items ($totalFormatted)")
        StorageRow("Registered audit_log.db", "${snapshot.auditEventCount} events")
        StorageRow("DataStore feature_flags", "vip_banner=${snapshot.vipBanner}, discount=$discountFormatted")
        StorageRow("SharedPrefs app_settings", "env=${snapshot.env}")
        StorageRow("MMKV auth_store", "access=${snapshot.accessTokenPresent}, refresh='${snapshot.refreshToken}'")
        StorageRow("Stress Burst", stressStatus)
    }
}

@Composable
private fun StorageRow(
    label: String,
    value: String,
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        BasicText(text = label, style = TextStyle(color = TEXT_MUTED, fontSize = 12.sp))
        BasicText(text = value, style = TextStyle(color = TEXT_PRIMARY, fontSize = 12.sp))
    }
}

private const val POLL_INTERVAL_MS: Long = 500L
private val BG_PRIMARY: Color = Color(0xFF0D1117)
private val BG_CARD: Color = Color(0xFF161B22)
private val BORDER_SUBTLE: Color = Color(0xFF30363D)
private val TEXT_PRIMARY: Color = Color(0xFFE6EDF3)
private val TEXT_MUTED: Color = Color(0xFF8B949E)
private val ACCENT_BLUE: Color = Color(0xFF2F81F7)
private val ACCENT_GREEN: Color = Color(0xFF3FB950)
private val ACCENT_RED: Color = Color(0xFFF85149)
private val ACCENT_AMBER: Color = Color(0xFFD29922)
