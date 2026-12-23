package io.droidxray.internal.probes.ui

import android.view.View
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

internal class UiCaptureOptions(
    val maxDepth: Int = DEFAULT_MAX_DEPTH,
    val onlyVisible: Boolean = true,
    val includeComposeUnmerged: Boolean = false,
) {
    companion object {
        const val MIN_DEPTH: Int = 1
        const val MAX_DEPTH: Int = 40
        const val DEFAULT_MAX_DEPTH: Int = 18
    }
}

internal class UiBounds(
    val left: Int,
    val top: Int,
    val right: Int,
    val bottom: Int,
) {
    val width: Int
        get() = (right - left).coerceAtLeast(0)

    val height: Int
        get() = (bottom - top).coerceAtLeast(0)

    val isNonEmpty: Boolean
        get() = width > 0 && height > 0

    val centerX: Int
        get() = (left + right) / 2

    val centerY: Int
        get() = (top + bottom) / 2
}

/**
 * Leak-free target reference captured alongside a UI snapshot so `ui_perform_action` can resolve
 * `nodeId` targets without retaining strong references to Activities, Views, or Flutter bridges.
 */
internal class UiTargetEntry(
    val bounds: UiBounds,
    val viewRef: WeakReference<View>? = null,
    val flutterBridgeRef: WeakReference<Any>? = null,
    val flutterVirtualId: Int = -1,
)

/**
 * Lightweight immutable node captured on the main thread with zero `org.json` allocation.
 */
@Suppress("LongParameterList")
internal class UiNodeSnapshot(
    val id: String,
    val framework: String,
    val className: String,
    val role: String? = null,
    val resourceId: String? = null,
    val testTag: String? = null,
    val text: String? = null,
    val contentDescription: String? = null,
    val bounds: UiBounds,
    val visible: Boolean,
    val clickable: Boolean,
    val enabled: Boolean,
    val selected: Boolean,
    val focused: Boolean,
    val checked: Boolean? = null,
    val focusable: Boolean? = null,
    val scrollable: Boolean? = null,
    val children: List<UiNodeSnapshot> = emptyList(),
) {
    companion object {
        const val FRAMEWORK_VIEW: String = "view"
        const val FRAMEWORK_COMPOSE: String = "compose"
        const val FRAMEWORK_FLUTTER: String = "flutter"
    }
}

internal class UiCaptureSnapshot(
    val foregroundActivity: String?,
    val captureDurationMs: Long,
    val options: UiCaptureOptions,
    val totalNodes: Int,
    val composeDetected: Boolean,
    val roots: List<UiNodeSnapshot>,
    val flutterDetected: Boolean = false,
    val needsFlutterSemanticsRetry: Boolean = false,
    val targets: Map<String, UiTargetEntry> = emptyMap(),
) {
    internal fun toJson(): JSONObject {
        val rootsArray = JSONArray()
        for (root in roots) rootsArray.put(nodeToJson(root))
        return JSONObject()
            .put("foregroundActivity", foregroundActivity ?: JSONObject.NULL)
            .put("captureDurationMs", captureDurationMs)
            .put("maxDepth", options.maxDepth)
            .put("onlyVisible", options.onlyVisible)
            .put("includeComposeUnmerged", options.includeComposeUnmerged)
            .put("totalNodes", totalNodes)
            .put("composeDetected", composeDetected)
            .put("flutterDetected", flutterDetected)
            .put("roots", rootsArray)
    }

    private fun nodeToJson(node: UiNodeSnapshot): JSONObject {
        val childrenArray = JSONArray()
        for (child in node.children) childrenArray.put(nodeToJson(child))
        val boundsArray =
            JSONArray()
                .put(node.bounds.left)
                .put(node.bounds.top)
                .put(node.bounds.right)
                .put(node.bounds.bottom)
        return JSONObject()
            .put("id", node.id)
            .put("framework", node.framework)
            .put("className", node.className)
            .putOpt("role", node.role)
            .putOpt("resourceId", node.resourceId)
            .putOpt("testTag", node.testTag)
            .putOpt("text", node.text)
            .putOpt("contentDescription", node.contentDescription)
            .put("bounds", boundsArray)
            .put("visible", node.visible)
            .put("clickable", node.clickable)
            .put("enabled", node.enabled)
            .put("selected", node.selected)
            .put("focused", node.focused)
            .putOpt("checked", node.checked)
            .putOpt("focusable", node.focusable)
            .putOpt("scrollable", node.scrollable)
            .put("children", childrenArray)
    }

    companion object {
        internal fun empty(
            foregroundActivity: String?,
            options: UiCaptureOptions,
            captureDurationMs: Long = 0L,
        ): UiCaptureSnapshot =
            UiCaptureSnapshot(
                foregroundActivity = foregroundActivity,
                captureDurationMs = captureDurationMs,
                options = options,
                totalNodes = 0,
                composeDetected = false,
                roots = emptyList(),
            )
    }
}

internal object UiSnapshotTreeOps {
    internal fun countNodes(roots: List<UiNodeSnapshot>): Int {
        var total = 0
        for (root in roots) total += countSubtree(root)
        return total
    }

    internal fun filterTree(
        roots: List<UiNodeSnapshot>,
        options: UiCaptureOptions,
    ): List<UiNodeSnapshot> {
        val result = ArrayList<UiNodeSnapshot>(roots.size)
        for (root in roots) {
            filterNode(root, currentDepth = 1, options = options)?.let(result::add)
        }
        return result
    }

    private fun filterNode(
        node: UiNodeSnapshot,
        currentDepth: Int,
        options: UiCaptureOptions,
    ): UiNodeSnapshot? {
        if (options.onlyVisible && !node.visible) return null
        val filteredChildren =
            if (currentDepth >= options.maxDepth || node.children.isEmpty()) {
                emptyList()
            } else {
                val list = ArrayList<UiNodeSnapshot>(node.children.size)
                for (child in node.children) {
                    filterNode(child, currentDepth + 1, options)?.let(list::add)
                }
                list
            }
        if (options.onlyVisible && !node.bounds.isNonEmpty && filteredChildren.isEmpty()) return null
        return UiNodeSnapshot(
            id = node.id,
            framework = node.framework,
            className = node.className,
            role = node.role,
            resourceId = node.resourceId,
            testTag = node.testTag,
            text = node.text,
            contentDescription = node.contentDescription,
            bounds = node.bounds,
            visible = node.visible,
            clickable = node.clickable,
            enabled = node.enabled,
            selected = node.selected,
            focused = node.focused,
            checked = node.checked,
            focusable = node.focusable,
            scrollable = node.scrollable,
            children = filteredChildren,
        )
    }

    private fun countSubtree(node: UiNodeSnapshot): Int {
        var count = 1
        for (child in node.children) count += countSubtree(child)
        return count
    }
}

/**
 * Serializes a [UiCaptureSnapshot] to `org.json.JSONObject`.
 *
 * MUST ONLY be called off the Android main thread (on `DroidXRayDispatchers.io`).
 */
internal object UiSnapshotJsonSerializer {
    internal fun toJson(snapshot: UiCaptureSnapshot): JSONObject = snapshot.toJson()
}
