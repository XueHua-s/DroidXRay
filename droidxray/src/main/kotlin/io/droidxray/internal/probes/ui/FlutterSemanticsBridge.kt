package io.droidxray.internal.probes.ui

import android.graphics.Rect
import android.os.Bundle
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import io.droidxray.internal.util.SafeCatcher
import java.lang.ref.WeakReference
import java.lang.reflect.Field
import java.lang.reflect.Method
import kotlin.math.roundToInt

/**
 * Pure-reflection Flutter semantics bridge with zero Flutter compile/runtime dependency.
 *
 * Reads `AccessibilityBridge.flutterSemanticsTree` directly without calling
 * `createAccessibilityNodeInfo()` so Flutter's `accessibleNavigation` flag stays untouched.
 * Supports Flutter 3.x `int` flags, `long` flags (3.27+/3.50+), and object-wrapped `SemanticsFlags`.
 * All reflective boundaries run through [SafeCatcher] so `CancellationException` propagates and
 * linkage errors degrade cleanly.
 */
internal object FlutterSemanticsBridge {
    internal const val FLUTTER_VIEW_CLASS: String = "io.flutter.embedding.android.FlutterView"
    private const val BRIDGE_CLASS: String = "io.flutter.view.AccessibilityBridge"
    private const val NODE_CLASS: String = "io.flutter.view.AccessibilityBridge\$SemanticsNode"
    private const val MAX_NODES: Int = 1_000

    private const val F_HAS_CHECKED: Int = 1 shl 0
    private const val F_CHECKED: Int = 1 shl 1
    private const val F_SELECTED: Int = 1 shl 2
    private const val F_BUTTON: Int = 1 shl 3
    private const val F_TEXT_FIELD: Int = 1 shl 4
    private const val F_FOCUSED: Int = 1 shl 5
    private const val F_HAS_ENABLED: Int = 1 shl 6
    private const val F_ENABLED: Int = 1 shl 7
    private const val F_HEADER: Int = 1 shl 9
    private const val F_HIDDEN: Int = 1 shl 13
    private const val F_IMAGE: Int = 1 shl 14
    private const val F_HAS_TOGGLED: Int = 1 shl 16
    private const val F_TOGGLED: Int = 1 shl 17
    private const val F_SCROLL: Int = 1 shl 18
    private const val F_FOCUSABLE: Int = 1 shl 21
    private const val F_LINK: Int = 1 shl 22
    private const val F_SLIDER: Int = 1 shl 23
    private const val F_INTERACTIVE: Int =
        F_HAS_CHECKED or F_CHECKED or F_SELECTED or F_BUTTON or F_TEXT_FIELD or F_FOCUSED or
            F_HAS_TOGGLED or F_TOGGLED or F_SCROLL or F_FOCUSABLE or F_LINK
    private const val OBJ_SHIFTS: String = "ABCDEFGHJNOQRSVWX"

    private val COORD_NAMES: Array<String> = arrayOf("left", "top", "right", "bottom")
    private val OBJ_FLAGS: Array<String> =
        arrayOf(
            "hasCheckedState",
            "isChecked",
            "isSelected",
            "isButton",
            "isTextField",
            "isFocused",
            "hasEnabledState",
            "isEnabled",
            "isHeader",
            "isHidden",
            "isImage",
            "hasToggledState",
            "isToggled",
            "hasImplicitScrolling",
            "isFocusable",
            "isLink",
            "isSlider",
        )

    internal fun isFlutterView(
        view: Any,
        targetClassName: String = FLUTTER_VIEW_CLASS,
    ): Boolean {
        var cls: Class<*>? = view.javaClass
        while (cls != null && cls != Any::class.java) {
            if (cls.name == targetClassName) return true
            cls = cls.superclass
        }
        return false
    }

    /** [metrics] packs `[viewScreenX, viewScreenY, startDepth, flutterViewIndex, windowShown(0|1)]`. */
    internal fun captureFlutterChildren(
        flutterView: Any,
        metrics: IntArray,
        options: UiCaptureOptions,
        targetCollector: MutableMap<String, UiTargetEntry>? = null,
        enableTriggeredOut: BooleanArray? = null,
    ): List<UiNodeSnapshot> {
        val startDepth = metrics[2]
        if (startDepth > options.maxDepth) return emptyList()
        val bridge = extractBridge(flutterView) ?: return emptyList()
        val roots = resolveRoots(readField(bridge, "flutterSemanticsTree") as? Map<*, *>)
        if (roots.isEmpty()) {
            val enabled = enableSemantics(flutterView, bridge)
            if (enableTriggeredOut != null) enableTriggeredOut[0] = enabled
            return emptyList()
        }
        // State: [ox, oy, maxDepth, viewIdx, windowShown, visitedCount, nextSyntheticId, onlyVisible]
        val st =
            intArrayOf(
                metrics[0],
                metrics[1],
                options.maxDepth,
                metrics[3],
                metrics[4],
                0,
                -1,
                if (options.onlyVisible) 1 else 0,
            )
        val seen = HashSet<Int>()
        val vRef = (flutterView as? View)?.let { WeakReference(it) }
        val bRef = WeakReference(bridge)
        val out = ArrayList<UiNodeSnapshot>(roots.size)
        for (root in roots) {
            captureNode(root, startDepth, st, seen, vRef, bRef, targetCollector)?.let { out.add(it) }
        }
        return out
    }

    internal fun performSetText(
        bridge: Any,
        virtualViewId: Int,
        text: String,
        bundleArg: Any? = null,
    ): Boolean =
        SafeCatcher.runIsolatedOrDefault(false) {
            var method: Method? = null
            for (m in bridge.javaClass.methods) {
                val p = m.parameterTypes
                if (m.name == "performAction" && p.size == 3 && p[0] == Int::class.javaPrimitiveType) {
                    method = m
                    break
                }
            }
            if (method == null) {
                false
            } else {
                val args =
                    bundleArg
                        ?: Bundle().apply {
                            putString(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
                        }
                (method.invoke(bridge, virtualViewId, AccessibilityNodeInfo.ACTION_SET_TEXT, args) as? Boolean) == true
            }
        }

    private fun extractBridge(flutterView: Any): Any? {
        readField(flutterView, "accessibilityBridge")?.let { return it }
        return SafeCatcher.runIsolatedOrNull {
            var cls: Class<*>? = flutterView.javaClass
            var found: Any? = null
            while (cls != null && cls != Any::class.java && found == null) {
                val f = cls.declaredFields.firstOrNull { it.type.name == BRIDGE_CLASS }
                if (f != null) {
                    f.isAccessible = true
                    found = f.get(flutterView)
                }
                cls = cls.superclass
            }
            found
        }
    }

    private fun enableSemantics(
        flutterView: Any,
        bridge: Any,
    ): Boolean {
        val engine = call0(flutterView, "getAttachedFlutterEngine")
        val ch =
            (if (engine != null) call0(engine, "getAccessibilityChannel") else null)
                ?: readField(bridge, "accessibilityChannel")
                ?: return false
        return SafeCatcher.runIsolatedOrDefault(false) {
            ch.javaClass.getMethod("onAndroidAccessibilityEnabled").invoke(ch)
            true
        }
    }

    private fun resolveRoots(tree: Map<*, *>?): List<Any> {
        if (tree.isNullOrEmpty()) return emptyList()
        tree[0]?.let { return listOf(it) }
        val roots = ArrayList<Any>()
        for (v in tree.values) {
            if (v != null && readField(v, "parent") == null) roots.add(v)
        }
        return roots
    }

    private fun captureNode(
        node: Any,
        depth: Int,
        st: IntArray,
        seen: HashSet<Int>,
        vRef: WeakReference<View>?,
        bRef: WeakReference<Any>?,
        targets: MutableMap<String, UiTargetEntry>?,
    ): UiNodeSnapshot? {
        val rawId = (readField(node, "id") as? Number)?.toInt() ?: st[6]--
        if (st[5] >= MAX_NODES || !seen.add(rawId)) return null
        st[5]++

        val flags = readFlags(node)
        val hidden = (flags and F_HIDDEN) != 0
        val onlyVisible = st[7] != 0
        if (onlyVisible && hidden) return null

        val bounds = readBounds(node, st[0], st[1])
        val children = captureChildren(node, depth, st, seen, vRef, bRef, targets)
        val visible = !hidden && (bounds.isNonEmpty || st[4] == 0)
        val snap = buildSnapshot(rawId, node, flags, bounds, visible, children, st[3], onlyVisible) ?: return null
        targets?.put(snap.id, UiTargetEntry(bounds, vRef, bRef, rawId))
        return snap
    }

    private fun captureChildren(
        node: Any,
        depth: Int,
        st: IntArray,
        seen: HashSet<Int>,
        vRef: WeakReference<View>?,
        bRef: WeakReference<Any>?,
        targets: MutableMap<String, UiTargetEntry>?,
    ): List<UiNodeSnapshot> {
        if (depth >= st[2]) return emptyList()
        val raw = readField(node, "childrenInTraversalOrder") as? List<*> ?: return emptyList()
        val list = ArrayList<UiNodeSnapshot>(raw.size)
        for (c in raw) {
            if (c == null || st[5] >= MAX_NODES) break
            captureNode(c, depth + 1, st, seen, vRef, bRef, targets)?.let { list.add(it) }
        }
        return list
    }

    @Suppress("LongParameterList")
    private fun buildSnapshot(
        rawId: Int,
        node: Any,
        flags: Int,
        bounds: UiBounds,
        visible: Boolean,
        children: List<UiNodeSnapshot>,
        viewIdx: Int,
        onlyVisible: Boolean,
    ): UiNodeSnapshot? {
        val actions = (readField(node, "actions") as? Number)?.toInt() ?: 0
        val scroll = (flags and F_SCROLL) != 0 || (actions and 60) != 0
        val role = inferRole(flags, scroll)
        val tag = readStr(node, "identifier")
        val text = joinPair(readStr(node, "label"), readStr(node, "value"))
        val desc = joinPair(readStr(node, "hint"), readStr(node, "tooltip"))
        val hasContent = text != null || desc != null || tag != null || role != null
        val interactive = (actions and 63) != 0 || (flags and F_INTERACTIVE) != 0
        val keepLeaf = visible && (rawId == 0 || hasContent || interactive)
        if (onlyVisible && children.isEmpty() && !keepLeaf) return null

        val sb = StringBuilder("flutter_")
        if (viewIdx != 0) sb.append(viewIdx).append('_')
        return createNode(sb.append(rawId).toString(), role, tag, text, desc, bounds, flags, actions, visible, children)
    }

    @Suppress("LongParameterList")
    private fun createNode(
        id: String,
        role: String?,
        tag: String?,
        text: String?,
        desc: String?,
        bounds: UiBounds,
        flags: Int,
        actions: Int,
        visible: Boolean,
        children: List<UiNodeSnapshot>,
    ): UiNodeSnapshot {
        val scroll = (flags and F_SCROLL) != 0 || (actions and 60) != 0
        val hasCheck = (flags and (F_HAS_CHECKED or F_HAS_TOGGLED)) != 0
        val checked = (flags and (F_CHECKED or F_TOGGLED)) != 0
        val focusable = (flags and (F_FOCUSABLE or F_TEXT_FIELD)) != 0
        return UiNodeSnapshot(
            id = id,
            framework = UiNodeSnapshot.FRAMEWORK_FLUTTER,
            className = NODE_CLASS,
            role = role,
            testTag = tag,
            text = text,
            contentDescription = desc,
            bounds = bounds,
            visible = visible,
            clickable = (actions and 3) != 0 || (flags and (F_BUTTON or F_LINK)) != 0,
            enabled = (flags and F_HAS_ENABLED) == 0 || (flags and F_ENABLED) != 0,
            selected = (flags and F_SELECTED) != 0 || checked,
            focused = (flags and F_FOCUSED) != 0,
            checked = if (hasCheck || checked) checked else null,
            focusable = if (focusable) true else null,
            scrollable = if (scroll) true else null,
            children = children,
        )
    }

    private fun inferRole(
        f: Int,
        scroll: Boolean,
    ): String? =
        when {
            (f and F_TEXT_FIELD) != 0 -> "TextField"
            (f and F_BUTTON) != 0 -> "Button"
            (f and F_HAS_TOGGLED) != 0 -> "Switch"
            (f and F_HAS_CHECKED) != 0 -> "Checkbox"
            (f and F_SLIDER) != 0 -> "Slider"
            (f and F_LINK) != 0 -> "Link"
            (f and F_IMAGE) != 0 -> "Image"
            (f and F_HEADER) != 0 -> "Header"
            scroll -> "ScrollView"
            else -> null
        }

    private fun readFlags(node: Any): Int {
        val raw = readField(node, "flags") ?: return 0
        if (raw is Number) return raw.toInt()
        val num = (readField(raw, "bitmask") ?: readField(raw, "value") ?: readField(raw, "flags")) as? Number
        if (num != null) return num.toInt()
        var mask = 0
        for (i in OBJ_FLAGS.indices) {
            val name = OBJ_FLAGS[i]
            if (readField(raw, name) == true || call0(raw, name) == true) mask = mask or (1 shl (OBJ_SHIFTS[i] - 'A'))
        }
        return mask
    }

    private fun readBounds(
        node: Any,
        ox: Int,
        oy: Int,
    ): UiBounds {
        val rObj = readField(node, "globalRect")
        if (rObj is Rect) return UiBounds(ox + rObj.left, oy + rObj.top, ox + rObj.right, oy + rObj.bottom)
        val src = rObj ?: node
        val c = IntArray(4)
        for (i in 0..3) {
            val v = (readField(src, COORD_NAMES[i]) as? Number)?.toFloat() ?: return UiBounds(0, 0, 0, 0)
            c[i] = v.roundToInt()
        }
        return UiBounds(ox + c[0], oy + c[1], ox + c[2], oy + c[3])
    }

    private fun joinPair(
        a: String?,
        b: String?,
    ): String? =
        when {
            a != null && b != null && a != b -> StringBuilder(a).append('\n').append(b).toString()
            a != null -> a
            else -> b
        }

    private fun readStr(
        target: Any,
        name: String,
    ): String? = (readField(target, name) as? CharSequence)?.toString()?.takeIf { it.isNotEmpty() }

    private fun readField(
        target: Any,
        name: String,
    ): Any? =
        SafeCatcher.runIsolatedOrNull {
            var cls: Class<*>? = target.javaClass
            var f: Field? = null
            while (cls != null && cls != Any::class.java && f == null) {
                try {
                    f = cls.getDeclaredField(name)
                } catch (_: NoSuchFieldException) {
                    cls = cls.superclass
                }
            }
            f?.apply { isAccessible = true }?.get(target)
        }

    private fun call0(
        target: Any,
        methodName: String,
    ): Any? = SafeCatcher.runIsolatedOrNull { target.javaClass.getMethod(methodName).invoke(target) }
}
