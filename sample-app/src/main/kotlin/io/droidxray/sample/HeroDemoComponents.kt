@file:Suppress("ktlint:standard:function-naming", "FunctionNaming")

package io.droidxray.sample

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal const val CANVAS_BG_ARGB: Int = 0xFFF8FAFC.toInt()

internal object HeroPalette {
    val cardShape: RoundedCornerShape = RoundedCornerShape(14.dp)
    val innerShape: RoundedCornerShape = RoundedCornerShape(8.dp)
    val buttonShape: RoundedCornerShape = RoundedCornerShape(10.dp)
    val pillShape: RoundedCornerShape = RoundedCornerShape(999.dp)

    val canvasBg: Color = Color(0xFFF8FAFC)
    val slate100: Color = Color(0xFFF1F5F9)
    val slate200: Color = Color(0xFFE2E8F0)
    val slate500: Color = Color(0xFF64748B)
    val slate600: Color = Color(0xFF475569)
    val slate900: Color = Color(0xFF0F172A)

    val indigo600: Color = Color(0xFF4F46E5)
    val emerald700: Color = Color(0xFF047857)
    val rose700: Color = Color(0xFFBE123C)
    val amber700: Color = Color(0xFFB45309)

    val vipIndigoBg: Color = Color(0xFF1E1B4B)
    val vipGoldBorder: Color = Color(0xFFF59E0B)
    val vipGoldText: Color = Color(0xFFFEF3C7)
}

internal enum class PillTone(
    val bg: Color,
    val border: Color,
    val fg: Color,
    val dot: Color,
) {
    EMERALD(
        bg = Color(0xFFECFDF5),
        border = Color(0xFFA7F3D0),
        fg = Color(0xFF047857),
        dot = Color(0xFF10B981),
    ),
    ROSE(
        bg = Color(0xFFFFF1F2),
        border = Color(0xFFFECDD3),
        fg = Color(0xFFBE123C),
        dot = Color(0xFFE11D48),
    ),
    AMBER(
        bg = Color(0xFFFFFBEB),
        border = Color(0xFFFDE68A),
        fg = Color(0xFFB45309),
        dot = Color(0xFFF59E0B),
    ),
    INDIGO(
        bg = Color(0xFFEEF2FF),
        border = Color(0xFFC7D2FE),
        fg = Color(0xFF3730A3),
        dot = Color(0xFF4F46E5),
    ),
    SLATE(
        bg = Color(0xFFF1F5F9),
        border = Color(0xFFCBD5E1),
        fg = Color(0xFF334155),
        dot = Color(0xFF64748B),
    ),
}

internal data class PillSpec(
    val label: String,
    val tone: PillTone,
)

internal data class DetailStripSpec(
    val label: String,
    val value: String,
    val valueColor: Color,
)

internal data class ActionButtonSpec(
    val label: String,
    val testTag: String,
    val backgroundColor: Color,
)

internal data class ActionCardSpec(
    val step: String,
    val title: String,
    val subtitle: String,
    val badge: PillSpec,
    val detail: DetailStripSpec,
    val statusMessage: String,
    val statusTone: PillTone,
    val button: ActionButtonSpec,
)

@Composable
internal fun MetricTile(
    label: String,
    value: String,
    caption: String,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier =
            modifier
                .clip(HeroPalette.innerShape)
                .background(HeroPalette.canvasBg)
                .border(1.dp, HeroPalette.slate200, HeroPalette.innerShape)
                .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        BasicText(
            text = label,
            style =
                TextStyle(
                    color = HeroPalette.slate500,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                ),
            maxLines = 1,
        )
        BasicText(
            text = value,
            style =
                TextStyle(
                    color = accent,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.ExtraBold,
                    fontFamily = FontFamily.Monospace,
                ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        BasicText(
            text = caption,
            style = TextStyle(color = HeroPalette.slate600, fontSize = 11.sp),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
internal fun StatusPill(
    label: String,
    tone: PillTone,
    showDot: Boolean,
) {
    Row(
        modifier =
            Modifier
                .clip(HeroPalette.pillShape)
                .background(tone.bg)
                .border(1.dp, tone.border, HeroPalette.pillShape)
                .padding(horizontal = 9.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (showDot) {
            Box(
                modifier =
                    Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(tone.dot),
            )
        }
        BasicText(
            text = label,
            style =
                TextStyle(
                    color = tone.fg,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                ),
            maxLines = 1,
        )
    }
}

@Composable
internal fun StorageMetricRow(
    label: String,
    value: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = label,
            style =
                TextStyle(
                    color = HeroPalette.slate600,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                ),
            modifier = Modifier.padding(end = 10.dp),
        )
        BasicText(
            text = value,
            style =
                TextStyle(
                    color = HeroPalette.slate900,
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.SemiBold,
                    textAlign = TextAlign.End,
                ),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
        )
    }
}

@Composable
internal fun CardDivider() {
    Box(
        modifier =
            Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(HeroPalette.slate100),
    )
}

internal fun parsePortBadge(runtimeStatus: String): PillSpec {
    val running = runtimeStatus.contains("running=true")
    val port = PORT_REGEX.find(runtimeStatus)?.groupValues?.getOrNull(1)
    return when {
        running && port != null -> PillSpec(label = ":$port LIVE", tone = PillTone.EMERALD)
        port != null -> PillSpec(label = ":$port IDLE", tone = PillTone.AMBER)
        else -> PillSpec(label = "OFFLINE", tone = PillTone.SLATE)
    }
}

private val PORT_REGEX: Regex = Regex("port=(\\d+)")
