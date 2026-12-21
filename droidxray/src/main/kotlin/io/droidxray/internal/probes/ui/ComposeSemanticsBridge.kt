package io.droidxray.internal.probes.ui

import android.view.View
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsConfiguration
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsOwner
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import io.droidxray.internal.util.SafeCatcher
import kotlin.math.roundToInt

/**
 * Isolated `compileOnly` Jetpack Compose semantics bridge.
 *
 * THIS IS THE ONLY FILE PERMITTED TO IMPORT `androidx.compose.ui.*`.
 * Callers MUST guard access behind `ClassPresenceGate.isPresent(SEMANTICS_OWNER_CLASS)` so hosts
 * without Compose never trigger class verification or `NoClassDefFoundError`.
 *
 * Runs strictly on the main thread during bounded UI capture and NEVER touches `org.json.*`.
 */
internal object ComposeSemanticsBridge {
    internal const val ANDROID_COMPOSE_VIEW_CLASS: String = "androidx.compose.ui.platform.AndroidComposeView"
    internal const val SEMANTICS_OWNER_CLASS: String = "androidx.compose.ui.semantics.SemanticsOwner"
    private const val COMPOSE_NODE_CLASS: String = "androidx.compose.ui.semantics.SemanticsNode"

    internal fun captureComposeChildren(
        composeView: View,
        viewScreenX: Int,
        viewScreenY: Int,
        startDepth: Int,
        options: UiCaptureOptions,
        windowShown: Boolean = true,
    ): List<UiNodeSnapshot> {
        if (startDepth > options.maxDepth) {
            return emptyList()
        }
        val owner = extractSemanticsOwner(composeView) ?: return emptyList()
        val rootNode =
            SafeCatcher.runIsolatedOrNull {
                if (options.includeComposeUnmerged) {
                    owner.unmergedRootSemanticsNode
                } else {
                    owner.rootSemanticsNode
                }
            } ?: return emptyList()

        val snapshot =
            captureSemanticsNode(
                node = rootNode,
                offsetX = viewScreenX,
                offsetY = viewScreenY,
                currentDepth = startDepth,
                options = options,
                windowShown = windowShown,
            )
        return if (snapshot != null) listOf(snapshot) else emptyList()
    }

    private fun extractSemanticsOwner(view: View): SemanticsOwner? {
        val viaInterface =
            SafeCatcher.runIsolatedOrNull {
                if (view is RootForTest) view.semanticsOwner else null
            }
        if (viaInterface != null) {
            return viaInterface
        }
        return SafeCatcher.runIsolatedOrNull {
            val getter =
                view.javaClass.methods.firstOrNull { method ->
                    method.name == "getSemanticsOwner" && method.parameterTypes.isEmpty()
                }
            getter?.invoke(view) as? SemanticsOwner
        }
    }

    private fun captureSemanticsNode(
        node: SemanticsNode,
        offsetX: Int,
        offsetY: Int,
        currentDepth: Int,
        options: UiCaptureOptions,
        windowShown: Boolean,
    ): UiNodeSnapshot? {
        val config = node.config
        val hidden = isHiddenFromUser(config)
        if (options.onlyVisible && hidden) {
            return null
        }

        val bounds = extractScreenBounds(node, offsetX, offsetY)
        val children =
            if (currentDepth >= options.maxDepth) {
                emptyList()
            } else {
                captureChildList(node, offsetX, offsetY, currentDepth + 1, options, windowShown)
            }
        val visible = !hidden && (bounds.isNonEmpty || !windowShown)
        if (options.onlyVisible && !visible && children.isEmpty()) {
            return null
        }

        val identity =
            UiNodeIdentity(
                id = "compose_${node.id}",
                framework = UiNodeSnapshot.FRAMEWORK_COMPOSE,
                className = COMPOSE_NODE_CLASS,
                role = config.getOrNull(SemanticsProperties.Role)?.toString(),
                resourceId = null,
                testTag = config.getOrNull(SemanticsProperties.TestTag),
            )
        val state =
            UiNodeState(
                visible = visible,
                clickable = SemanticsActions.OnClick in config,
                enabled = SemanticsProperties.Disabled !in config,
                selected = isSelectedOrToggledOn(config),
                focused = config.getOrNull(SemanticsProperties.Focused) == true,
            )
        return UiNodeSnapshot(
            identity = identity,
            text = extractText(config),
            contentDescription = extractContentDescription(config),
            bounds = bounds,
            state = state,
            children = children,
        )
    }

    private fun captureChildList(
        node: SemanticsNode,
        offsetX: Int,
        offsetY: Int,
        nextDepth: Int,
        options: UiCaptureOptions,
        windowShown: Boolean,
    ): List<UiNodeSnapshot> {
        val rawChildren = SafeCatcher.runIsolatedOrNull { node.children }.orEmpty()
        if (rawChildren.isEmpty()) {
            return emptyList()
        }
        val snapshots = ArrayList<UiNodeSnapshot>(rawChildren.size)
        for (child in rawChildren) {
            val captured = captureSemanticsNode(child, offsetX, offsetY, nextDepth, options, windowShown)
            if (captured != null) {
                snapshots.add(captured)
            }
        }
        return snapshots
    }

    private fun extractScreenBounds(
        node: SemanticsNode,
        offsetX: Int,
        offsetY: Int,
    ): UiBounds {
        val rect = SafeCatcher.runIsolatedOrNull { node.boundsInRoot } ?: return UiBounds(0, 0, 0, 0)
        return UiBounds(
            left = offsetX + rect.left.roundToInt(),
            top = offsetY + rect.top.roundToInt(),
            right = offsetX + rect.right.roundToInt(),
            bottom = offsetY + rect.bottom.roundToInt(),
        )
    }

    private fun extractText(config: SemanticsConfiguration): String? {
        val textParts = config.getOrNull(SemanticsProperties.Text)
        val editable = config.getOrNull(SemanticsProperties.EditableText)?.text
        val joined =
            if (!textParts.isNullOrEmpty()) {
                textParts.joinToString(separator = "\n") { it.text }.takeIf { it.isNotEmpty() }
            } else {
                null
            }
        return when {
            joined != null && !editable.isNullOrEmpty() && joined != editable -> "$joined\n$editable"
            joined != null -> joined
            !editable.isNullOrEmpty() -> editable
            else -> null
        }
    }

    private fun extractContentDescription(config: SemanticsConfiguration): String? {
        val descriptions = config.getOrNull(SemanticsProperties.ContentDescription) ?: return null
        if (descriptions.isEmpty()) {
            return null
        }
        return descriptions.joinToString(separator = ", ").takeIf { it.isNotEmpty() }
    }

    private fun isSelectedOrToggledOn(config: SemanticsConfiguration): Boolean {
        val selected = config.getOrNull(SemanticsProperties.Selected) == true
        val toggledOn = config.getOrNull(SemanticsProperties.ToggleableState) == ToggleableState.On
        return selected || toggledOn
    }

    private fun isHiddenFromUser(config: SemanticsConfiguration): Boolean {
        for (entry in config) {
            val keyName = entry.key.name
            if (keyName == "InvisibleToUser" || keyName == "HideFromAccessibility") {
                return true
            }
        }
        return false
    }
}
