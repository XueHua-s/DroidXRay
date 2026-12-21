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

/**
 * Main-thread Android `View`/`ViewGroup` hierarchy capturer with optional isolated handoff to
 * [ComposeSemanticsBridge].
 *
 * Intentionally has ZERO `org.json.*` imports so JSON serialization can never run on the main thread.
 */
internal object ViewHierarchyCapturer {
    private const val ANDROID_COMPOSE_VIEW_CLASS: String = "androidx.compose.ui.platform.AndroidComposeView"
    private const val COMPOSE_SEMANTICS_OWNER_CLASS: String = "androidx.compose.ui.semantics.SemanticsOwner"
    private const val ANDROID_RES_PACKAGE: String = "android"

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

        val context = CaptureContext(options = options, windowShown = decorView.isShown)
        val rootNode = captureView(decorView, currentDepth = 1, context = context)
        val roots = if (rootNode != null) listOf(rootNode) else emptyList()
        return UiCaptureSnapshot(
            foregroundActivity = activityName,
            captureDurationMs = elapsedMillis(startNs),
            options = options,
            totalNodes = UiSnapshotTreeOps.countNodes(roots),
            composeDetected = context.composeDetected,
            roots = roots,
        )
    }

    private fun captureView(
        view: View,
        currentDepth: Int,
        context: CaptureContext,
    ): UiNodeSnapshot? {
        val isShown =
            resolveViewShown(
                windowShown = context.windowShown,
                isRootDecor = currentDepth == 1,
                viewIsShown = view.isShown,
                visibility = view.visibility,
            )
        if (context.options.onlyVisible && !isShown) {
            return null
        }

        view.getLocationOnScreen(context.locationScratch)
        val left = context.locationScratch[0]
        val top = context.locationScratch[1]
        val bounds = UiBounds(left = left, top = top, right = left + view.width, bottom = top + view.height)

        val children = captureChildren(view, left, top, currentDepth, context)
        val visible = isShown && (bounds.isNonEmpty || !context.windowShown)
        if (context.options.onlyVisible && !visible && children.isEmpty()) {
            return null
        }

        val nodeId = "view_${context.nextViewIndex()}"
        val identity =
            UiNodeIdentity(
                id = nodeId,
                framework = UiNodeSnapshot.FRAMEWORK_VIEW,
                className = view.javaClass.name,
                role = inferViewRole(view),
                resourceId = resolveResourceId(view),
                testTag = view.tag as? String,
            )
        val state =
            UiNodeState(
                visible = visible,
                clickable = view.isClickable,
                enabled = view.isEnabled,
                selected = view.isSelected || (view is Checkable && view.isChecked),
                focused = view.isFocused,
            )
        return UiNodeSnapshot(
            identity = identity,
            text = extractViewText(view),
            contentDescription = view.contentDescription?.toString()?.takeIf { it.isNotEmpty() },
            bounds = bounds,
            state = state,
            children = children,
        )
    }

    private fun captureChildren(
        view: View,
        screenX: Int,
        screenY: Int,
        currentDepth: Int,
        context: CaptureContext,
    ): List<UiNodeSnapshot> {
        if (currentDepth >= context.options.maxDepth) {
            detectComposeEvenAtMaxDepth(view, context)
            return emptyList()
        }

        val collected = ArrayList<UiNodeSnapshot>()
        if (view.javaClass.name == ANDROID_COMPOSE_VIEW_CLASS) {
            context.composeDetected = true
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
                                options = context.options,
                                windowShown = context.windowShown,
                            )
                        }.getOrDefault(emptyList())
                collected.addAll(composeNodes)
            }
        }

        if (view is ViewGroup) {
            val childCount = view.childCount
            for (index in 0 until childCount) {
                val child = view.getChildAt(index) ?: continue
                val childSnapshot = captureView(child, currentDepth + 1, context)
                if (childSnapshot != null) {
                    collected.add(childSnapshot)
                }
            }
        }
        return collected
    }

    private fun detectComposeEvenAtMaxDepth(
        view: View,
        context: CaptureContext,
    ) {
        if (view.javaClass.name == ANDROID_COMPOSE_VIEW_CLASS) {
            context.composeDetected = true
        }
    }

    private fun resolveResourceId(view: View): String? {
        val viewId = view.id
        if (viewId == View.NO_ID || viewId == 0) {
            return null
        }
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
        if (view !is TextView) {
            return null
        }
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

    private class CaptureContext(
        val options: UiCaptureOptions,
        val windowShown: Boolean,
    ) {
        val locationScratch: IntArray = IntArray(2)
        var composeDetected: Boolean = false
        private var viewCounter: Int = 0

        fun nextViewIndex(): Int = viewCounter++
    }
}
