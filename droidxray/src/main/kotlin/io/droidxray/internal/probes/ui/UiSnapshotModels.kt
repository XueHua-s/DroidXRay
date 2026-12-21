package io.droidxray.internal.probes.ui

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import org.json.JSONObject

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
}

internal class UiNodeIdentity(
    val id: String,
    val framework: String,
    val className: String,
    val role: String? = null,
    val resourceId: String? = null,
    val testTag: String? = null,
)

internal class UiNodeState(
    val visible: Boolean,
    val clickable: Boolean,
    val enabled: Boolean,
    val selected: Boolean,
    val focused: Boolean,
)

/**
 * Lightweight immutable node captured on the main thread with zero `org.json` allocation.
 */
internal class UiNodeSnapshot(
    val identity: UiNodeIdentity,
    val text: String? = null,
    val contentDescription: String? = null,
    val bounds: UiBounds,
    val state: UiNodeState,
    val children: List<UiNodeSnapshot> = emptyList(),
) {
    companion object {
        const val FRAMEWORK_VIEW: String = "view"
        const val FRAMEWORK_COMPOSE: String = "compose"
    }
}

internal class UiCaptureSnapshot(
    val foregroundActivity: String?,
    val captureDurationMs: Long,
    val options: UiCaptureOptions,
    val totalNodes: Int,
    val composeDetected: Boolean,
    val roots: List<UiNodeSnapshot>,
) {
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
        for (root in roots) {
            total += countSubtree(root)
        }
        return total
    }

    internal fun filterTree(
        roots: List<UiNodeSnapshot>,
        options: UiCaptureOptions,
    ): List<UiNodeSnapshot> {
        val result = ArrayList<UiNodeSnapshot>(roots.size)
        for (root in roots) {
            val filtered = filterNode(root, currentDepth = 1, options = options)
            if (filtered != null) {
                result.add(filtered)
            }
        }
        return result
    }

    private fun filterNode(
        node: UiNodeSnapshot,
        currentDepth: Int,
        options: UiCaptureOptions,
    ): UiNodeSnapshot? {
        if (options.onlyVisible && !node.state.visible) {
            return null
        }
        val filteredChildren =
            if (currentDepth >= options.maxDepth || node.children.isEmpty()) {
                emptyList()
            } else {
                val list = ArrayList<UiNodeSnapshot>(node.children.size)
                for (child in node.children) {
                    val kept = filterNode(child, currentDepth + 1, options)
                    if (kept != null) {
                        list.add(kept)
                    }
                }
                list
            }
        if (options.onlyVisible && !node.bounds.isNonEmpty && filteredChildren.isEmpty()) {
            return null
        }
        return UiNodeSnapshot(
            identity = node.identity,
            text = node.text,
            contentDescription = node.contentDescription,
            bounds = node.bounds,
            state = node.state,
            children = filteredChildren,
        )
    }

    private fun countSubtree(node: UiNodeSnapshot): Int {
        var count = 1
        for (child in node.children) {
            count += countSubtree(child)
        }
        return count
    }
}

/**
 * Serializes a [UiCaptureSnapshot] to `org.json.JSONObject`.
 *
 * MUST ONLY be called off the Android main thread (on `DroidXRayDispatchers.io`).
 */
internal object UiSnapshotJsonSerializer {
    internal fun toJson(snapshot: UiCaptureSnapshot): JSONObject {
        val rootsArray = JSONArray()
        for (root in snapshot.roots) {
            rootsArray.put(nodeToJson(root))
        }
        return JsonHelpers.obj {
            put("foregroundActivity", snapshot.foregroundActivity)
            put("captureDurationMs", snapshot.captureDurationMs)
            put("maxDepth", snapshot.options.maxDepth)
            put("onlyVisible", snapshot.options.onlyVisible)
            put("includeComposeUnmerged", snapshot.options.includeComposeUnmerged)
            put("totalNodes", snapshot.totalNodes)
            put("composeDetected", snapshot.composeDetected)
            put("roots", rootsArray)
        }
    }

    private fun nodeToJson(node: UiNodeSnapshot): JSONObject {
        val childrenArray = JSONArray()
        for (child in node.children) {
            childrenArray.put(nodeToJson(child))
        }
        val boundsArray =
            JSONArray()
                .put(node.bounds.left)
                .put(node.bounds.top)
                .put(node.bounds.right)
                .put(node.bounds.bottom)

        return JsonHelpers.obj {
            put("id", node.identity.id)
            put("framework", node.identity.framework)
            put("className", node.identity.className)
            putIfNotNull("role", node.identity.role)
            putIfNotNull("resourceId", node.identity.resourceId)
            putIfNotNull("testTag", node.identity.testTag)
            putIfNotNull("text", node.text)
            putIfNotNull("contentDescription", node.contentDescription)
            put("bounds", boundsArray)
            put("visible", node.state.visible)
            put("clickable", node.state.clickable)
            put("enabled", node.state.enabled)
            put("selected", node.state.selected)
            put("focused", node.state.focused)
            put("children", childrenArray)
        }
    }
}
