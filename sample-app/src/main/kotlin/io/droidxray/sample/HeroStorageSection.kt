@file:Suppress("ktlint:standard:function-naming", "FunctionNaming")

package io.droidxray.sample

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

@Composable
internal fun LiveStorageCard(
    snapshot: DemoStorageSnapshot,
    stressStatus: String,
) {
    val totalFormatted = String.format(Locale.US, "$%.2f", snapshot.cartTotalCents / 100.0)
    val discountFormatted = String.format(Locale.US, "%.2f", snapshot.discount)

    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(HeroPalette.cardShape)
                .background(Color.White)
                .border(1.dp, HeroPalette.slate200, HeroPalette.cardShape)
                .padding(16.dp)
                .testTag("live_storage_card"),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StatusPill(label = "03", tone = PillTone.INDIGO, showDot = false)
                BasicText(
                    text = "Live Storage Sync",
                    style = TextStyle(color = HeroPalette.slate900, fontSize = 16.sp, fontWeight = FontWeight.Bold),
                )
            }
            StatusPill(label = "4 ENGINES", tone = PillTone.SLATE, showDot = false)
        }

        if (snapshot.vipBanner) {
            VipBannerCard()
        }

        StorageMetricsGrid(
            snapshot = snapshot,
            totalFormatted = totalFormatted,
            discountFormatted = discountFormatted,
        )

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            StorageMetricRow("SQLite cart_items", "${snapshot.cartItemCount} items ($totalFormatted)")
            CardDivider()
            StorageMetricRow("audit_log.db", "${snapshot.auditEventCount} events")
            CardDivider()
            StorageMetricRow(
                "DataStore feature_flags",
                "vip_banner=${snapshot.vipBanner}, discount=$discountFormatted",
            )
            CardDivider()
            StorageMetricRow("SharedPrefs app_settings", "env=${snapshot.env}")
            CardDivider()
            StorageMetricRow(
                "MMKV auth_store",
                "access=${snapshot.accessTokenPresent}, refresh='${snapshot.refreshToken}'",
            )
            CardDivider()
            StorageMetricRow("Stress Burst", stressStatus)
        }
    }
}

@Composable
private fun StorageMetricsGrid(
    snapshot: DemoStorageSnapshot,
    totalFormatted: String,
    discountFormatted: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        MetricTile(
            label = "CART TOTAL",
            value = totalFormatted,
            caption = "${snapshot.cartItemCount} items",
            accent = HeroPalette.indigo600,
            modifier = Modifier.weight(1f),
        )
        MetricTile(
            label = "AUDIT LOG",
            value = snapshot.auditEventCount.toString(),
            caption = "events",
            accent = HeroPalette.emerald700,
            modifier = Modifier.weight(1f),
        )
        MetricTile(
            label = "DISCOUNT",
            value = discountFormatted,
            caption = "DataStore",
            accent = HeroPalette.amber700,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun VipBannerCard() {
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(HeroPalette.vipIndigoBg)
                .border(1.5.dp, HeroPalette.vipGoldBorder, RoundedCornerShape(12.dp))
                .padding(horizontal = 12.dp, vertical = 12.dp)
                .testTag("vip_banner_badge"),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier =
                Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(HeroPalette.vipGoldBorder)
                    .padding(horizontal = 8.dp, vertical = 4.dp),
        ) {
            BasicText(
                text = "VIP",
                style =
                    TextStyle(
                        color = HeroPalette.vipIndigoBg,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        fontFamily = FontFamily.Monospace,
                    ),
            )
        }
        BasicText(
            text = "VIP BANNER ACTIVE (DataStore feature_flags.vip_banner = true)",
            style = TextStyle(color = HeroPalette.vipGoldText, fontSize = 12.sp, fontWeight = FontWeight.Bold),
            modifier = Modifier.weight(1f),
        )
    }
}
