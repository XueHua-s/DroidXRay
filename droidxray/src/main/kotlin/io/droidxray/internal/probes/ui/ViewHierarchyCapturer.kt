package io.droidxray.internal.probes.ui

import android.app.Activity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.Checkable
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.RadioButton
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.SafeCatcher
import java.lang.ref.WeakReference

/**
 * Main-thread Android `View`/`ViewGroup` hierarchy capturer with isolated handoff to
 * [ComposeSemanticsBridge] and [FlutterSemanticsBridge].
 *
 * Intentionally has ZERO `org.json.*` imports so JSON serialization can never run on the main thread.
 */
internal object ViewHierarchyCapturer {
    private const val ANDROID_COMPOSE_VIEW_CLASS: String = "androidx.compose.ui.platform.AndroidComposeView"
    private const val COMPOSE_SEMANTICS_OWNER_CLASS: String = "androidx.compose.ui.semantics.SemanticsOwner"
    private const val ANDROID_RES_PACKAGE: String = "android"
    private const val FLAG_WINDOW_SHOWN: Int = 1
    private const val FLAG_COMPOSE: Int = 2
    private const val FLAG_FLUTTER: Int = 4
    private const val FLAG_FLUTTER_RETRY: Int = 8

    internal fun capture(
        activity: Activity,
        options: UiCaptureOptions,
    ): UiCaptureSnapshot {
        val startNs = System.nanoTime()
        val activityName = activity.javaClass.name
        val decorView = activity.window?.decorView
        if (decorView == null) {
            return UiCaptureSnapshot.empty(
                foregroundActivity = activityName,
                options = options,
                captureDurationMs = elapsedMillis(startNs),
            )
        }

        // State array: [locX, locY, flagsBitmask, viewCounter, flutterViewCounter]
        val state = intArrayOf(0, 0, if (decorView.isShown) FLAG_WINDOW_SHOWN else 0, 0, 0)
        val targets = HashMap<String, UiTargetEntry>()
        val rootNode = captureView(decorView, currentDepth = 1, options = options, state = state, targets = targets)
        val roots = if (rootNode != null) listOf(rootNode) else emptyList()
        val flags = state[2]
        return UiCaptureSnapshot(
            foregroundActivity = activityName,
            captureDurationMs = elapsedMillis(startNs),
            options = options,
            totalNodes = if (rootNode != null) countSubtree(rootNode) else 0,
            composeDetected = (flags and FLAG_COMPOSE) != 0,
            roots = roots,
            flutterDetected = (flags and FLAG_FLUTTER) != 0,
            needsFlutterSemanticsRetry = (flags and FLAG_FLUTTER_RETRY) != 0,
            targets = targets,
        )
    }

    private fun countSubtree(node: UiNodeSnapshot): Int {
        var count = 1
        for (child in node.children) count += countSubtree(child)
        return count
    }

    private fun captureView(
        view: View,
        currentDepth: Int,
        options: UiCaptureOptions,
        state: IntArray,
        targets: MutableMap<String, UiTargetEntry>,
    ): UiNodeSnapshot? {
        val windowShown = (state[2] and FLAG_WINDOW_SHOWN) != 0
        val isShown =
            resolveViewShown(
                windowShown = windowShown,
                isRootDecor = currentDepth == 1,
                viewIsShown = view.isShown,
                visibility = view.visibility,
            )
        if (options.onlyVisible && !isShown) return null

        view.getLocationOnScreen(state)
        val left = state[0]
        val top = state[1]
        val bounds = UiBounds(left = left, top = top, right = left + view.width, bottom = top + view.height)

        val children = captureChildren(view, left, top, currentDepth, options, state, targets)
        val visible = isShown && (bounds.isNonEmpty || !windowShown)
        if (options.onlyVisible && !visible && children.isEmpty()) return null

        val nodeId = "view_${state[3]++}"
        targets[nodeId] = UiTargetEntry(bounds = bounds, viewRef = WeakReference(view))
        return UiNodeSnapshot(
            id = nodeId,
            framework = UiNodeSnapshot.FRAMEWORK_VIEW,
            className = view.javaClass.name,
            role = inferViewRole(view),
            resourceId = resolveResourceId(view),
            testTag = view.tag as? String,
            text = extractViewText(view),
            contentDescription = view.contentDescription?.toString()?.takeIf { it.isNotEmpty() },
            bounds = bounds,
            visible = visible,
            clickable = view.isClickable,
            enabled = view.isEnabled,
            selected = view.isSelected || (view is Checkable && view.isChecked),
            focused = view.isFocused,
            children = children,
        )
    }

    @Suppress("LongParameterList")
    private fun captureChildren(
        view: View,
        screenX: Int,
        screenY: Int,
        currentDepth: Int,
        options: UiCaptureOptions,
        state: IntArray,
        targets: MutableMap<String, UiTargetEntry>,
    ): List<UiNodeSnapshot> {
        if (currentDepth >= options.maxDepth) {
            if (view.javaClass.name == ANDROID_COMPOSE_VIEW_CLASS) state[2] = state[2] or FLAG_COMPOSE
            if (FlutterSemanticsBridge.isFlutterView(view)) state[2] = state[2] or FLAG_FLUTTER
            return emptyList()
        }

        val collected = ArrayList<UiNodeSnapshot>()
        captureEmbeddedFrameworkChildren(view, screenX, screenY, currentDepth, options, state, targets, collected)

        if (view is ViewGroup) {
            val childCount = view.childCount
            for (index in 0 until childCount) {
                val child = view.getChildAt(index) ?: continue
                captureView(child, currentDepth + 1, options, state, targets)?.let(collected::add)
            }
        }
        return collected
    }

    @Suppress("LongParameterList")
    private fun captureEmbeddedFrameworkChildren(
        view: View,
        screenX: Int,
        screenY: Int,
        currentDepth: Int,
        options: UiCaptureOptions,
        state: IntArray,
        targets: MutableMap<String, UiTargetEntry>,
        collected: MutableList<UiNodeSnapshot>,
    ) {
        val windowShown = (state[2] and FLAG_WINDOW_SHOWN) != 0
        if (view.javaClass.name == ANDROID_COMPOSE_VIEW_CLASS) {
            state[2] = state[2] or FLAG_COMPOSE
            // Cross-module ART/R8 isolation invariant: ComposeSemanticsBridge is only entered
            // behind ClassPresenceGate and its entry point is kept from R8 inlining in
            // droidxray/proguard-rules.pro so View-only hosts never verify Compose bytecode.
            if (ClassPresenceGate.isPresent(COMPOSE_SEMANTICS_OWNER_CLASS)) {
                val composeNodes =
                    SafeCatcher
                        .runIsolated {
                            ComposeSemanticsBridge.captureComposeChildren(
                                composeView = view,
                                viewScreenX = screenX,
                                viewScreenY = screenY,
                                startDepth = currentDepth + 1,
                                options = options,
                                windowShown = windowShown,
                            )
                        }.getOrDefault(emptyList())
                if (composeNodes.isNotEmpty()) registerSubtreeNodes(composeNodes, WeakReference(view), targets)
                collected.addAll(composeNodes)
            }
        }

        if (FlutterSemanticsBridge.isFlutterView(view)) {
            state[2] = state[2] or FLAG_FLUTTER
            val metrics =
                intArrayOf(
                    screenX,
                    screenY,
                    currentDepth + 1,
                    state[4]++,
                    if (windowShown) 1 else 0,
                )
            val enableFlag = BooleanArray(1)
            val flutterNodes =
                SafeCatcher
                    .runIsolated {
                        FlutterSemanticsBridge.captureFlutterChildren(
                            flutterView = view,
                            metrics = metrics,
                            options = options,
                            targetCollector = targets,
                            enableTriggeredOut = enableFlag,
                        )
                    }.getOrDefault(emptyList())
            if (enableFlag[0]) state[2] = state[2] or FLAG_FLUTTER_RETRY
            collected.addAll(flutterNodes)
        }
    }

    private fun registerSubtreeNodes(
        nodes: List<UiNodeSnapshot>,
        ref: WeakReference<View>,
        targets: MutableMap<String, UiTargetEntry>,
    ) {
        for (node in nodes) {
            targets[node.id] = UiTargetEntry(bounds = node.bounds, viewRef = ref)
            if (node.children.isNotEmpty()) registerSubtreeNodes(node.children, ref, targets)
        }
    }

    private fun resolveResourceId(view: View): String? {
        val viewId = view.id
        if (viewId == View.NO_ID || viewId == 0) return null
        return SafeCatcher.runIsolatedOrNull {
            val resources = view.resources ?: return@runIsolatedOrNull null
            val entryName = resources.getResourceEntryName(viewId)
            val pkgName = SafeCatcher.runIsolatedOrNull { resources.getResourcePackageName(viewId) }
            val appPkg = view.context?.packageName
            when {
                pkgName.isNullOrEmpty() || pkgName == appPkg -> entryName
                pkgName == ANDROID_RES_PACKAGE -> "$ANDROID_RES_PACKAGE:id/$entryName"
                else -> "$pkgName:id/$entryName"
            }
        }
    }

    private fun extractViewText(view: View): String? {
        if (view !is TextView) return null
        val text = view.text?.toString()?.takeIf { it.isNotEmpty() }
        return text ?: view.hint?.toString()?.takeIf { it.isNotEmpty() }
    }

    private fun inferViewRole(view: View): String? =
        when (view) {
            is CheckBox -> "Checkbox"
            is Switch -> "Switch"
            is RadioButton -> "RadioButton"
            is EditText -> "EditText"
            is Button, is ImageButton -> "Button"
            is TextView -> "Text"
            is ImageView -> "Image"
            is ScrollView, is HorizontalScrollView -> "ScrollView"
            is ViewGroup -> "Container"
            else -> null
        }

    internal fun resolveViewShown(
        windowShown: Boolean,
        isRootDecor: Boolean,
        viewIsShown: Boolean,
        visibility: Int,
    ): Boolean =
        when {
            windowShown -> viewIsShown
            isRootDecor -> visibility != View.GONE
            else -> visibility == View.VISIBLE
        }

    private fun elapsedMillis(startNs: Long): Long = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)
}
