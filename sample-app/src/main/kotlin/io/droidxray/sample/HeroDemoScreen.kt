@file:Suppress("ktlint:standard:function-naming", "FunctionNaming")

package io.droidxray.sample

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
internal fun HeroDemoScreen(controller: DemoAppController) {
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
                .background(HeroPalette.canvasBg)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        TopAppHeader(runtimeStatus = runtimeStatus)

        HeroActionCard(
            spec = buildLoginCardSpec(feedback = feedback, snapshot = snapshot),
            onClick = {
                scope.launch(Dispatchers.IO) {
                    controller.triggerLoginAndProfile()
                    snapshot = controller.storage.readSnapshot()
                }
            },
        )

        HeroActionCard(
            spec = buildCheckoutCardSpec(feedback = feedback),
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
private fun TopAppHeader(runtimeStatus: String) {
    val portBadge = parsePortBadge(runtimeStatus)
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(HeroPalette.cardShape)
                .background(Color.White)
                .border(1.dp, HeroPalette.slate200, HeroPalette.cardShape)
                .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f),
            ) {
                Box(
                    modifier =
                        Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(HeroPalette.indigo600),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(
                        text = "DX",
                        style =
                            TextStyle(
                                color = Color.White,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.ExtraBold,
                                fontFamily = FontFamily.Monospace,
                            ),
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    BasicText(
                        text = "DX · DroidXRay Demo",
                        style = TextStyle(color = HeroPalette.slate900, fontSize = 18.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.testTag("hero_title"),
                    )
                    BasicText(
                        text = "Live Layout Inspector & MCP Showcase",
                        style = TextStyle(color = HeroPalette.slate500, fontSize = 11.sp),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            StatusPill(label = portBadge.label, tone = portBadge.tone, showDot = true)
        }

        Box(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(HeroPalette.innerShape)
                    .background(HeroPalette.slate100)
                    .padding(horizontal = 10.dp, vertical = 7.dp),
        ) {
            BasicText(
                text = runtimeStatus,
                style = TextStyle(color = HeroPalette.slate600, fontSize = 11.sp, fontFamily = FontFamily.Monospace),
                modifier = Modifier.testTag("runtime_status"),
            )
        }
    }
}

@Composable
private fun HeroActionCard(
    spec: ActionCardSpec,
    onClick: () -> Unit,
) {
    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(HeroPalette.cardShape)
                .background(Color.White)
                .border(1.dp, HeroPalette.slate200, HeroPalette.cardShape)
                .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f),
            ) {
                StatusPill(label = spec.step, tone = PillTone.INDIGO, showDot = false)
                BasicText(
                    text = spec.title,
                    style = TextStyle(color = HeroPalette.slate900, fontSize = 16.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            StatusPill(label = spec.badge.label, tone = spec.badge.tone, showDot = true)
        }

        BasicText(
            text = spec.subtitle,
            style = TextStyle(color = HeroPalette.slate600, fontSize = 12.sp, fontWeight = FontWeight.Medium),
        )

        ActionDetailStrip(detail = spec.detail)

        Box(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(HeroPalette.innerShape)
                    .background(spec.statusTone.bg)
                    .border(1.dp, spec.statusTone.border, HeroPalette.innerShape)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            BasicText(
                text = spec.statusMessage,
                style =
                    TextStyle(
                        color = spec.statusTone.fg,
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Medium,
                    ),
            )
        }

        Box(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(HeroPalette.buttonShape)
                    .background(spec.button.backgroundColor)
                    .clickable(onClick = onClick)
                    .padding(horizontal = 16.dp, vertical = 12.dp)
                    .testTag(spec.button.testTag),
            contentAlignment = Alignment.Center,
        ) {
            BasicText(
                text = spec.button.label,
                style = TextStyle(color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold),
            )
        }
    }
}

@Composable
private fun ActionDetailStrip(detail: DetailStripSpec) {
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(HeroPalette.innerShape)
                .background(HeroPalette.canvasBg)
                .border(1.dp, HeroPalette.slate200, HeroPalette.innerShape)
                .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = detail.label,
            style = TextStyle(color = HeroPalette.slate500, fontSize = 11.sp),
            modifier = Modifier.padding(end = 8.dp),
        )
        BasicText(
            text = detail.value,
            style =
                TextStyle(
                    color = detail.valueColor,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Monospace,
                    textAlign = TextAlign.End,
                ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
        )
    }
}

private fun buildLoginCardSpec(
    feedback: DemoUiFeedback,
    snapshot: DemoStorageSnapshot,
): ActionCardSpec {
    val hasToken = snapshot.refreshToken.isNotBlank()
    val tone = if (feedback.loginSucceeded) PillTone.EMERALD else PillTone.ROSE
    return ActionCardSpec(
        step = "01",
        title = "Hero Login",
        subtitle = "401 TOKEN_EXPIRED -> MMKV Fix -> 200 PRO",
        badge = PillSpec(label = if (feedback.loginSucceeded) "200 PRO" else "401 EXPIRED", tone = tone),
        detail =
            DetailStripSpec(
                label = "MMKV auth_store.refresh_token",
                value = if (hasToken) snapshot.refreshToken else "<EMPTY>",
                valueColor = if (hasToken) HeroPalette.emerald700 else HeroPalette.rose700,
            ),
        statusMessage = feedback.loginStatus,
        statusTone = tone,
        button =
            ActionButtonSpec(
                label = "Login & Load Profile",
                testTag = "btn_login",
                backgroundColor = HeroPalette.indigo600,
            ),
    )
}

private fun buildCheckoutCardSpec(feedback: DemoUiFeedback): ActionCardSpec {
    val tone = if (feedback.checkoutSucceeded) PillTone.EMERALD else PillTone.AMBER
    return ActionCardSpec(
        step = "02",
        title = "Checkout Recovery",
        subtitle = "500 Upstream -> Live HTTP Mock -> 200 OK",
        badge = PillSpec(label = if (feedback.checkoutSucceeded) "200 MOCKED" else "500 UPSTREAM", tone = tone),
        detail =
            DetailStripSpec(
                label = "Endpoint",
                value = "POST /api/v1/checkout",
                valueColor = if (feedback.checkoutSucceeded) HeroPalette.emerald700 else HeroPalette.slate900,
            ),
        statusMessage = feedback.checkoutStatus,
        statusTone = tone,
        button =
            ActionButtonSpec(
                label = "Checkout (500 -> Mock)",
                testTag = "btn_checkout_500",
                backgroundColor = HeroPalette.slate900,
            ),
    )
}

private const val POLL_INTERVAL_MS: Long = 500L
