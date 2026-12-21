package io.droidxray.internal.probes.ui

import android.view.View
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

class UiProbeModuleTest {
    private fun defaultState(
        visible: Boolean = true,
        clickable: Boolean = false,
    ): UiNodeState =
        UiNodeState(
            visible = visible,
            clickable = clickable,
            enabled = true,
            selected = false,
            focused = false,
        )

    private fun sampleTree(): UiNodeSnapshot {
        val deepLeaf =
            UiNodeSnapshot(
                identity =
                    UiNodeIdentity(
                        id = "compose_10",
                        framework = UiNodeSnapshot.FRAMEWORK_COMPOSE,
                        className = "androidx.compose.ui.semantics.SemanticsNode",
                        role = "Button",
                        testTag = "login_btn",
                    ),
                text = "Sign In",
                bounds = UiBounds(100, 400, 500, 520),
                state = defaultState(visible = true, clickable = true),
            )
        val hiddenNode =
            UiNodeSnapshot(
                identity =
                    UiNodeIdentity(
                        id = "view_2",
                        framework = UiNodeSnapshot.FRAMEWORK_VIEW,
                        className = "android.widget.TextView",
                        role = "Text",
                        resourceId = "hidden_banner",
                    ),
                text = "Hidden",
                bounds = UiBounds(0, 0, 100, 50),
                state = defaultState(visible = false),
            )
        val zeroBoundsLeaf =
            UiNodeSnapshot(
                identity =
                    UiNodeIdentity(
                        id = "view_3",
                        framework = UiNodeSnapshot.FRAMEWORK_VIEW,
                        className = "android.view.View",
                    ),
                bounds = UiBounds(10, 10, 10, 10),
                state = defaultState(visible = true),
            )
        val composeHost =
            UiNodeSnapshot(
                identity =
                    UiNodeIdentity(
                        id = "view_1",
                        framework = UiNodeSnapshot.FRAMEWORK_VIEW,
                        className = "androidx.compose.ui.platform.AndroidComposeView",
                        role = "Container",
                    ),
                bounds = UiBounds(0, 0, 1080, 2400),
                state = defaultState(visible = true),
                children = listOf(deepLeaf),
            )
        return UiNodeSnapshot(
            identity =
                UiNodeIdentity(
                    id = "view_0",
                    framework = UiNodeSnapshot.FRAMEWORK_VIEW,
                    className = "com.android.internal.policy.DecorView",
                    role = "Container",
                ),
            bounds = UiBounds(0, 0, 1080, 2400),
            state = defaultState(visible = true),
            children = listOf(composeHost, hiddenNode, zeroBoundsLeaf),
        )
    }

    @Test
    fun `filters depth and visibility accurately and serializes exact ui_dump_hierarchy contract`() {
        val rawRoot = sampleTree()
        val module =
            UiProbeModule.forTesting(
                targetResolver = { "com.example.LoginActivity" },
                targetCapturer = { activityName, options ->
                    val filtered = UiSnapshotTreeOps.filterTree(listOf(rawRoot), options)
                    UiCaptureSnapshot(
                        foregroundActivity = activityName,
                        captureDurationMs = 3L,
                        options = options,
                        totalNodes = UiSnapshotTreeOps.countNodes(filtered),
                        composeDetected = true,
                        roots = filtered,
                    )
                },
                mainThreadRunner = { _, task -> Result.success(task()) },
            )

        // Default onlyVisible=true prunes hiddenNode and zeroBoundsLeaf -> 3 nodes (decor -> composeHost -> login_btn)
        val visibleResult = module.execute(JSONObject())
        assertFalse(visibleResult.isError)
        val visibleJson = JSONObject(visibleResult.text)
        assertEquals("com.example.LoginActivity", visibleJson.getString("foregroundActivity"))
        assertEquals(3L, visibleJson.getLong("captureDurationMs"))
        assertEquals(18, visibleJson.getInt("maxDepth"))
        assertTrue(visibleJson.getBoolean("onlyVisible"))
        assertFalse(visibleJson.getBoolean("includeComposeUnmerged"))
        assertEquals(3, visibleJson.getInt("totalNodes"))
        assertTrue(visibleJson.getBoolean("composeDetected"))
        val rootChildren = visibleJson.getJSONArray("roots").getJSONObject(0).getJSONArray("children")
        assertEquals(1, rootChildren.length())
        val composeLeaf = rootChildren.getJSONObject(0).getJSONArray("children").getJSONObject(0)
        assertEquals("compose", composeLeaf.getString("framework"))
        assertEquals("login_btn", composeLeaf.getString("testTag"))
        assertEquals("Sign In", composeLeaf.getString("text"))
        assertEquals(4, composeLeaf.getJSONArray("bounds").length())

        // maxDepth=1 returns only root node with empty children
        val depthOne =
            module.execute(
                JsonHelpers.obj {
                    put("maxDepth", 1)
                    put("onlyVisible", true)
                },
            )
        assertFalse(depthOne.isError)
        val depthOneJson = JSONObject(depthOne.text)
        assertEquals(1, depthOneJson.getInt("totalNodes"))
        val depthOneChildren = depthOneJson.getJSONArray("roots").getJSONObject(0).getJSONArray("children")
        assertEquals(0, depthOneChildren.length())

        // onlyVisible=false retains hiddenNode and zeroBoundsLeaf -> all 5 nodes
        val allNodes =
            module.execute(
                JsonHelpers.obj {
                    put("onlyVisible", false)
                    put("includeComposeUnmerged", true)
                },
            )
        assertFalse(allNodes.isError)
        val allJson = JSONObject(allNodes.text)
        assertEquals(5, allJson.getInt("totalNodes"))
        assertFalse(allJson.getBoolean("onlyVisible"))
        assertTrue(allJson.getBoolean("includeComposeUnmerged"))
    }

    @Test
    fun `returns ERR_UI_CAPTURE_TIMEOUT when main thread capture exceeds timeout`() {
        val module =
            UiProbeModule.forTesting(
                targetResolver = { "com.example.SlowActivity" },
                targetCapturer = { name, options -> UiCaptureSnapshot.empty(name, options) },
                mainThreadRunner = { timeoutMs, _ ->
                    Result.failure(TimeoutException("Timed out after ${timeoutMs}ms"))
                },
                captureTimeoutMs = 50L,
            )

        val result = module.execute(JSONObject())
        assertTrue(result.isError)
        val body = JSONObject(result.text)
        assertEquals(UiProbeModule.ERR_UI_CAPTURE_TIMEOUT, body.getString("errorCode"))
    }

    @Test
    fun `proves capture runs on main thread while JSON serialization runs off main thread`() {
        val fakeMainExecutor =
            Executors.newSingleThreadExecutor { runnable ->
                Thread(runnable, "fake-android-main").apply { isDaemon = true }
            }
        val captureThreadName = AtomicReference<String>()
        val serializeThreadName = AtomicReference<String>()
        val captureFinishedBeforeSerialize = AtomicBoolean(false)
        val captureCompleted = AtomicBoolean(false)

        try {
            val module =
                UiProbeModule.forTesting(
                    targetResolver = { "com.example.MainActivity" },
                    targetCapturer = { activityName, options ->
                        captureThreadName.set(Thread.currentThread().name)
                        val snapshot = UiCaptureSnapshot.empty(activityName, options, captureDurationMs = 2L)
                        captureCompleted.set(true)
                        snapshot
                    },
                    mainThreadRunner = { timeoutMs, task ->
                        val latch = CountDownLatch(1)
                        val ref = AtomicReference<Result<UiCaptureSnapshot>>()
                        fakeMainExecutor.execute {
                            ref.set(Result.success(task()))
                            latch.countDown()
                        }
                        assertTrue(latch.await(timeoutMs, TimeUnit.MILLISECONDS))
                        ref.get()
                    },
                    jsonSerializer = { snapshot ->
                        serializeThreadName.set(Thread.currentThread().name)
                        captureFinishedBeforeSerialize.set(captureCompleted.get())
                        UiSnapshotJsonSerializer.toJson(snapshot)
                    },
                )

            val callerThread = Thread.currentThread().name
            val result = module.execute(JSONObject())
            assertFalse(result.isError)
            assertEquals("fake-android-main", captureThreadName.get())
            assertEquals(callerThread, serializeThreadName.get())
            assertNotEquals("fake-android-main", serializeThreadName.get())
            assertTrue(captureFinishedBeforeSerialize.get())
        } finally {
            fakeMainExecutor.shutdownNow()
        }
    }

    @Test
    fun `handles missing foreground Activity and missing Compose runtime gracefully`() {
        var mainThreadHopped = false
        val noActivityModule =
            UiProbeModule(
                foregroundActivityProvider = { null },
                mainThreadRunner = { _, task ->
                    mainThreadHopped = true
                    Result.success(task())
                },
            )

        val tools = noActivityModule.tools()
        assertEquals(1, tools.size)
        assertEquals(UiProbeModule.TOOL_DUMP_HIERARCHY, tools[0].name)
        assertEquals(true, tools[0].annotations.readOnlyHint)

        val result = tools[0].handler.execute(JSONObject())
        assertFalse(result.isError)
        assertFalse("Should not hop to main thread when no Activity is active", mainThreadHopped)
        val json = JSONObject(result.text)
        assertTrue(json.isNull("foregroundActivity"))
        assertEquals(0, json.getInt("totalNodes"))
        assertFalse(json.getBoolean("composeDetected"))
        assertEquals(0, json.getJSONArray("roots").length())

        // On JVM unit test classpath without Compose runtime, ClassPresenceGate safely reports false
        assertFalse(ClassPresenceGate.isPresent(ComposeSemanticsBridge.SEMANTICS_OWNER_CLASS))

        // Invalid maxDepth returns ERR_INVALID_ARGUMENT
        val badDepth =
            noActivityModule.execute(
                JsonHelpers.obj {
                    put("maxDepth", 0)
                },
            )
        assertTrue(badDepth.isError)
        assertEquals(UiProbeModule.ERR_INVALID_ARGUMENT, JSONObject(badDepth.text).getString("errorCode"))
    }

    @Test
    fun `resolveViewShown allows stopped root DecorView marked INVISIBLE while still pruning hidden children`() {
        // Active foreground window delegates directly to view.isShown
        assertTrue(ViewHierarchyCapturer.resolveViewShown(true, true, true, View.VISIBLE))
        assertFalse(ViewHierarchyCapturer.resolveViewShown(true, false, false, View.VISIBLE))

        // Stopped Activity behind keyguard: Android sets DecorView.visibility = INVISIBLE while children stay VISIBLE
        assertTrue(ViewHierarchyCapturer.resolveViewShown(false, true, false, View.INVISIBLE))
        assertFalse(ViewHierarchyCapturer.resolveViewShown(false, true, false, View.GONE))

        // Child views of a stopped Activity must still be View.VISIBLE to pass onlyVisible=true
        assertTrue(ViewHierarchyCapturer.resolveViewShown(false, false, false, View.VISIBLE))
        assertFalse(ViewHierarchyCapturer.resolveViewShown(false, false, false, View.INVISIBLE))
        assertFalse(ViewHierarchyCapturer.resolveViewShown(false, false, false, View.GONE))
    }
}
