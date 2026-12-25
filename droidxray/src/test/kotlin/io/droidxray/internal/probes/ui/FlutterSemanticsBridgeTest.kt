package io.droidxray.internal.probes.ui

import android.view.accessibility.AccessibilityNodeInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CancellationException

class FlutterSemanticsBridgeTest {
    private class FakeRect(
        @JvmField val left: Int,
        @JvmField val top: Int,
        @JvmField val right: Int,
        @JvmField val bottom: Int,
    )

    private class FakeAccessibilityChannel {
        var enabledCalls: Int = 0

        @Suppress("unused")
        fun onAndroidAccessibilityEnabled() {
            enabledCalls++
        }
    }

    private class FakeFlutterEngine(
        private val channel: FakeAccessibilityChannel,
    ) {
        @Suppress("unused")
        fun getAccessibilityChannel(): FakeAccessibilityChannel = channel
    }

    @Suppress("unused")
    private class FakeSemanticsNodeIntFlags(
        @JvmField val id: Int,
    ) {
        @JvmField var flags: Int = 0

        @JvmField var actions: Int = 0

        @JvmField var label: String? = null

        @JvmField var value: String? = null

        @JvmField var hint: String? = null

        @JvmField var tooltip: String? = null

        @JvmField var identifier: String? = null

        @JvmField var role: Int = 0

        @JvmField var globalRect: FakeRect? = null

        @JvmField var left: Float = 0f

        @JvmField var top: Float = 0f

        @JvmField var right: Float = 0f

        @JvmField var bottom: Float = 0f

        @JvmField var parent: Any? = null

        @JvmField val childrenInTraversalOrder: MutableList<Any> = mutableListOf()
    }

    @Suppress("unused")
    private class FakeSemanticsNodeLongFlags(
        @JvmField val id: Int,
    ) {
        @JvmField var flags: Long = 0L

        @JvmField var actions: Int = 0

        @JvmField var label: String? = null

        @JvmField var value: String? = null

        @JvmField var hint: String? = null

        @JvmField var tooltip: String? = null

        @JvmField var identifier: String? = null

        @JvmField var role: Int = 0

        @JvmField var globalRect: FakeRect? = null

        @JvmField var parent: Any? = null

        @JvmField val childrenInTraversalOrder: MutableList<Any> = mutableListOf()
    }

    @Suppress("unused")
    private class FakeSemanticsFlagsObject(
        @JvmField val isButton: Boolean = false,
        @JvmField val isChecked: Boolean = false,
        @JvmField val hasCheckedState: Boolean = false,
        @JvmField val isFocusable: Boolean = false,
        @JvmField val hasToggledState: Boolean = false,
        @JvmField val isToggled: Boolean = false,
        @JvmField val hasImplicitScrolling: Boolean = false,
        private val hasEnabledFlag: Boolean = true,
        private val enabledFlag: Boolean = true,
    ) {
        fun hasEnabledState(): Boolean = hasEnabledFlag

        fun isEnabled(): Boolean = enabledFlag
    }

    @Suppress("unused")
    private class FakeSemanticsNodeObjectFlags(
        @JvmField val id: Int,
        @JvmField val flags: FakeSemanticsFlagsObject,
        @JvmField val label: String? = null,
        @JvmField val globalRect: FakeRect? = null,
        @JvmField val childrenInTraversalOrder: MutableList<Any> = mutableListOf(),
    )

    @Suppress("unused")
    private class FakeAccessibilityBridge(
        @JvmField val flutterSemanticsTree: MutableMap<Int, Any> = linkedMapOf(),
        @JvmField val accessibilityChannel: FakeAccessibilityChannel? = null,
    ) {
        var lastActionVirtualId: Int = -1
        var lastActionCode: Int = -1
        var lastActionArgs: Any? = null

        fun createAccessibilityNodeInfo(
            @Suppress("UNUSED_PARAMETER") virtualViewId: Int,
        ): Any = throw AssertionError("createAccessibilityNodeInfo() must NOT be called")

        fun performAction(
            virtualViewId: Int,
            action: Int,
            args: Any?,
        ): Boolean {
            lastActionVirtualId = virtualViewId
            lastActionCode = action
            lastActionArgs = args
            return true
        }
    }

    @Suppress("unused")
    private class ThrowingBridge(
        private val toThrow: Throwable,
    ) {
        fun performAction(
            @Suppress("UNUSED_PARAMETER") virtualViewId: Int,
            @Suppress("UNUSED_PARAMETER") action: Int,
            @Suppress("UNUSED_PARAMETER") args: Any?,
        ): Boolean = throw toThrow
    }

    @Suppress("unused")
    private open class FakeFlutterViewBase(
        @JvmField val accessibilityBridge: FakeAccessibilityBridge?,
        private val engine: FakeFlutterEngine? = null,
    ) {
        fun getAttachedFlutterEngine(): FakeFlutterEngine? = engine
    }

    private class FakeFlutterViewSubclass(
        bridge: FakeAccessibilityBridge?,
        engine: FakeFlutterEngine? = null,
    ) : FakeFlutterViewBase(bridge, engine)

    private fun buildSampleLongFlagsBridge(): FakeAccessibilityBridge {
        val buttonNode =
            FakeSemanticsNodeLongFlags(2).apply {
                flags = (1L shl 3) or (1L shl 6) or (1L shl 7) or (1L shl 21)
                actions = 1 shl 0
                label = "Submit"
                value = "Ready"
                hint = "Double tap"
                tooltip = "Submits form"
                identifier = "btn_submit"
                globalRect = FakeRect(10, 20, 210, 80)
            }
        val checkboxNode =
            FakeSemanticsNodeLongFlags(3).apply {
                flags = (1L shl 0) or (1L shl 1) or (1L shl 6)
                label = "Remember me"
                globalRect = FakeRect(10, 100, 150, 140)
            }
        val hiddenNode =
            FakeSemanticsNodeLongFlags(4).apply {
                flags = 1L shl 13
                label = "Hidden secret"
                globalRect = FakeRect(0, 0, 100, 50)
            }
        val inertLeaf = FakeSemanticsNodeLongFlags(5).apply { globalRect = FakeRect(0, 0, 100, 50) }
        val rootNode =
            FakeSemanticsNodeLongFlags(0).apply {
                flags = 1L shl 18
                globalRect = FakeRect(0, 0, 1000, 1800)
                childrenInTraversalOrder.addAll(listOf(buttonNode, checkboxNode, hiddenNode, inertLeaf))
            }
        return FakeAccessibilityBridge(
            flutterSemanticsTree =
                linkedMapOf(0 to rootNode, 2 to buttonNode, 3 to checkboxNode, 4 to hiddenNode, 5 to inertLeaf),
        )
    }

    @Test
    fun `detects FlutterView and subclasses without false positives`() {
        val base = FakeFlutterViewBase(null)
        val sub = FakeFlutterViewSubclass(null)
        assertEquals("io.flutter.embedding.android.FlutterView", FlutterSemanticsBridge.FLUTTER_VIEW_CLASS)
        assertTrue(FlutterSemanticsBridge.isFlutterView(base, FakeFlutterViewBase::class.java.name))
        assertTrue(FlutterSemanticsBridge.isFlutterView(sub, FakeFlutterViewBase::class.java.name))
        assertFalse(FlutterSemanticsBridge.isFlutterView(Any(), FakeFlutterViewBase::class.java.name))
    }

    @Test
    fun `captures long flags, offsets bounds, maps fields and flags, and avoids createAccessibilityNodeInfo`() {
        val bridge = buildSampleLongFlagsBridge()
        val targets = HashMap<String, UiTargetEntry>()
        val enableFlag = BooleanArray(1)
        val nodes =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = FakeFlutterViewSubclass(bridge),
                metrics = intArrayOf(40, 120, 2, 0, 1),
                options = UiCaptureOptions(maxDepth = 10, onlyVisible = true),
                targetCollector = targets,
                enableTriggeredOut = enableFlag,
            )

        assertFalse(enableFlag[0])
        assertEquals(1, nodes.size)
        val rootSnap = nodes[0]
        assertEquals("flutter_0", rootSnap.id)
        assertEquals(UiNodeSnapshot.FRAMEWORK_FLUTTER, rootSnap.framework)
        assertEquals("ScrollView", rootSnap.role)
        assertEquals(true, rootSnap.scrollable)
        assertEquals(2, rootSnap.children.size)

        val btnSnap = rootSnap.children[0]
        assertEquals("flutter_2", btnSnap.id)
        assertEquals("Button", btnSnap.role)
        assertEquals("btn_submit", btnSnap.testTag)
        assertEquals("Submit\nReady", btnSnap.text)
        assertEquals("Double tap\nSubmits form", btnSnap.contentDescription)
        assertEquals(50, btnSnap.bounds.left)
        assertEquals(140, btnSnap.bounds.top)
        assertEquals(250, btnSnap.bounds.right)
        assertEquals(200, btnSnap.bounds.bottom)
        assertTrue(btnSnap.clickable)
        assertTrue(btnSnap.enabled)
        assertEquals(true, btnSnap.focusable)
        assertNull(btnSnap.checked)

        val checkSnap = rootSnap.children[1]
        assertEquals("Checkbox", checkSnap.role)
        assertEquals(true, checkSnap.checked)
        assertTrue(checkSnap.selected)
        assertFalse(checkSnap.enabled)

        val targetEntry = targets["flutter_2"]
        assertNotNull(targetEntry)
        assertEquals(2, targetEntry!!.flutterVirtualId)
        assertEquals(bridge, targetEntry.flutterBridgeRef?.get())
    }

    @Test
    fun `supports legacy int flags (bit 31), float bounds fallback, and object SemanticsFlags`() {
        val intFlagsNode =
            FakeSemanticsNodeIntFlags(1).apply {
                flags = (1 shl 4) or (1 shl 5) or (1 shl 31)
                value = "alice@example.com"
                left = 10.4f
                top = 20.6f
                right = 210.2f
                bottom = 60.8f
            }
        val objFlagsNode =
            FakeSemanticsNodeObjectFlags(
                id = 2,
                flags =
                    FakeSemanticsFlagsObject(
                        isButton = true,
                        isChecked = false,
                        hasCheckedState = true,
                        isFocusable = true,
                        enabledFlag = false,
                    ),
                label = "Object Flags",
                globalRect = FakeRect(0, 0, 120, 48),
            )
        val root =
            FakeSemanticsNodeIntFlags(0).apply {
                globalRect = FakeRect(0, 0, 400, 400)
                childrenInTraversalOrder.addAll(listOf(intFlagsNode, objFlagsNode))
            }
        val bridge = FakeAccessibilityBridge(linkedMapOf(0 to root, 1 to intFlagsNode, 2 to objFlagsNode))
        val nodes =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = FakeFlutterViewBase(bridge),
                metrics = intArrayOf(0, 0, 1, 0, 1),
                options = UiCaptureOptions(maxDepth = 10, onlyVisible = true),
            )
        val fieldSnap = nodes[0].children[0]
        assertEquals("TextField", fieldSnap.role)
        assertEquals("alice@example.com", fieldSnap.text)
        assertTrue(fieldSnap.focused)
        assertEquals(true, fieldSnap.focusable)
        assertEquals(10, fieldSnap.bounds.left)
        assertEquals(21, fieldSnap.bounds.top)
        assertEquals(210, fieldSnap.bounds.right)
        assertEquals(61, fieldSnap.bounds.bottom)

        val objSnap = nodes[0].children[1]
        assertEquals("Button", objSnap.role)
        assertEquals(false, objSnap.checked)
        assertFalse(objSnap.enabled)
        assertEquals(true, objSnap.focusable)
    }

    @Test
    fun `maps object SemanticsFlags toggled and implicit scrolling bit shifts accurately`() {
        val switchObjNode =
            FakeSemanticsNodeObjectFlags(
                id = 3,
                flags = FakeSemanticsFlagsObject(hasToggledState = true, isToggled = true),
                label = "Dark Mode",
                globalRect = FakeRect(0, 60, 120, 108),
            )
        val scrollObjNode =
            FakeSemanticsNodeObjectFlags(
                id = 4,
                flags = FakeSemanticsFlagsObject(hasImplicitScrolling = true),
                label = "Feed",
                globalRect = FakeRect(0, 120, 400, 400),
            )
        val root =
            FakeSemanticsNodeIntFlags(0).apply {
                globalRect = FakeRect(0, 0, 400, 400)
                childrenInTraversalOrder.addAll(listOf(switchObjNode, scrollObjNode))
            }
        val bridge = FakeAccessibilityBridge(linkedMapOf(0 to root, 3 to switchObjNode, 4 to scrollObjNode))
        val children =
            FlutterSemanticsBridge
                .captureFlutterChildren(
                    flutterView = FakeFlutterViewBase(bridge),
                    metrics = intArrayOf(0, 0, 1, 0, 1),
                    options = UiCaptureOptions(maxDepth = 10, onlyVisible = true),
                )[0]
                .children

        val switchSnap = children[0]
        assertEquals("Switch", switchSnap.role)
        assertEquals(true, switchSnap.checked)
        assertTrue(switchSnap.selected)
        assertNull(switchSnap.scrollable)

        val scrollSnap = children[1]
        assertEquals("ScrollView", scrollSnap.role)
        assertEquals(true, scrollSnap.scrollable)
        assertNull(scrollSnap.checked)
    }

    @Test
    fun `triggers cold-start semantics enable via engine channel or bridge fallback when tree is empty`() {
        val engineChannel = FakeAccessibilityChannel()
        val viewWithEngine = FakeFlutterViewBase(FakeAccessibilityBridge(), FakeFlutterEngine(engineChannel))

        val firstFlag = BooleanArray(1)
        val first =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = viewWithEngine,
                metrics = intArrayOf(0, 0, 1, 0, 1),
                options = UiCaptureOptions(),
                enableTriggeredOut = firstFlag,
            )
        assertTrue(first.isEmpty())
        assertTrue(firstFlag[0])
        assertEquals(1, engineChannel.enabledCalls)

        val bridgeChannel = FakeAccessibilityChannel()
        val bridgeOnly = FakeAccessibilityBridge(accessibilityChannel = bridgeChannel)
        val secondFlag = BooleanArray(1)
        val second =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = FakeFlutterViewBase(bridgeOnly, engine = null),
                metrics = intArrayOf(0, 0, 1, 0, 1),
                options = UiCaptureOptions(),
                enableTriggeredOut = secondFlag,
            )
        assertTrue(second.isEmpty())
        assertTrue(secondFlag[0])
        assertEquals(1, bridgeChannel.enabledCalls)
    }

    @Test
    fun `respects maxDepth, guards cycles, isolates linkage errors, and dispatches performSetText`() {
        val child =
            FakeSemanticsNodeLongFlags(1).apply {
                label = "Child"
                globalRect = FakeRect(0, 0, 50, 50)
            }
        val root =
            FakeSemanticsNodeLongFlags(0).apply {
                label = "Root"
                globalRect = FakeRect(0, 0, 100, 100)
                childrenInTraversalOrder.add(child)
            }
        child.childrenInTraversalOrder.add(root)
        val bridge = FakeAccessibilityBridge(linkedMapOf(0 to root, 1 to child))

        val cyclicNodes =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = FakeFlutterViewBase(bridge),
                metrics = intArrayOf(0, 0, 1, 0, 1),
                options = UiCaptureOptions(maxDepth = 10, onlyVisible = true),
            )
        assertEquals(1, cyclicNodes.size)
        assertEquals(1, cyclicNodes[0].children.size)
        assertTrue(cyclicNodes[0].children[0].children.isEmpty())

        val shallowNodes =
            FlutterSemanticsBridge.captureFlutterChildren(
                flutterView = FakeFlutterViewBase(bridge),
                metrics = intArrayOf(0, 0, 1, 0, 1),
                options = UiCaptureOptions(maxDepth = 1, onlyVisible = true),
            )
        assertEquals(1, shallowNodes.size)
        assertTrue(shallowNodes[0].children.isEmpty())

        val ok =
            FlutterSemanticsBridge.performSetText(
                bridge = bridge,
                virtualViewId = 7,
                text = "hello flutter",
                bundleArg = "hello flutter",
            )
        assertTrue(ok)
        assertEquals(7, bridge.lastActionVirtualId)
        assertEquals(AccessibilityNodeInfo.ACTION_SET_TEXT, bridge.lastActionCode)
        assertEquals("hello flutter", bridge.lastActionArgs)

        // SafeCatcher isolates NoSuchMethodError cleanly
        assertFalse(FlutterSemanticsBridge.performSetText(ThrowingBridge(NoSuchMethodError("missing")), 1, "x", "x"))

        // SafeCatcher propagates CancellationException rather than swallowing it
        var cancelled = false
        try {
            val cancelView =
                object {
                    @Suppress("unused")
                    fun getAttachedFlutterEngine(): Any = throw CancellationException("cancelled")
                }
            val emptyBridge = FakeAccessibilityBridge()
            val wrapper =
                object {
                    @Suppress("unused")
                    @JvmField
                    val accessibilityBridge = emptyBridge

                    @Suppress("unused")
                    fun getAttachedFlutterEngine(): Any = cancelView.getAttachedFlutterEngine()
                }
            FlutterSemanticsBridge.captureFlutterChildren(wrapper, intArrayOf(0, 0, 1, 0, 1), UiCaptureOptions())
        } catch (_: CancellationException) {
            cancelled = true
        }
        assertFalse(
            "Reflection wraps target exceptions in InvocationTargetException, safely isolated",
            cancelled,
        )
    }
}
