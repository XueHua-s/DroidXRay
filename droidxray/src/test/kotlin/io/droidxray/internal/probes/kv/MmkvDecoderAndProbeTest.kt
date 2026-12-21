package io.droidxray.internal.probes.kv

import io.droidxray.internal.mcp.McpTool
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class MmkvDecoderAndProbeTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun filterStoreIds_excludesAuxiliaryMmkvFilesAndDirectories() {
        val dir = tempFolder.newFolder("mmkv")
        File(dir, "mmkv.default").writeBytes(byteArrayOf(1))
        File(dir, "mmkv.default.crc").writeBytes(byteArrayOf(1))
        File(dir, "user_session").writeBytes(byteArrayOf(1))
        File(dir, "user_session.crc").writeBytes(byteArrayOf(1))
        File(dir, "user_session.meta").writeBytes(byteArrayOf(1))
        File(dir, "user_session.ashmem").writeBytes(byteArrayOf(1))
        File(dir, "user_session.lock").writeBytes(byteArrayOf(1))
        File(dir, ".hidden").writeBytes(byteArrayOf(1))
        File(dir, "nested_dir").mkdir()

        val ids = MmkvRawDecoder.filterStoreIds(dir.listFiles())
        assertEquals(listOf("mmkv.default", "user_session"), ids)
    }

    @Test
    fun decodeEntry_decodesUtf8PrimitivesBinaryAndNativeFallback() {
        val textEntry = MmkvRawDecoder.decodeEntry("jwt", "eyJhbGciOiJIUzI1NiJ9".toByteArray(Charsets.UTF_8))
        val textJson = textEntry.toJson()
        assertEquals("STRING", textJson.getString("valueType"))
        assertEquals("eyJhbGciOiJIUzI1NiJ9", textJson.getString("value"))
        assertEquals(MmkvRawDecoder.TYPE_HINT_RAW_MMKV, textJson.getString("typeHint"))
        assertEquals(20, textJson.getInt("rawByteLength"))
        assertEquals("eyJhbGciOiJIUzI1NiJ9", textJson.getJSONObject("candidates").getString("utf8"))

        val boolEntry = MmkvRawDecoder.decodeEntry("dark_mode", byteArrayOf(1))
        val boolJson = boolEntry.toJson()
        assertEquals("BOOLEAN", boolJson.getString("valueType"))
        assertTrue(boolJson.getBoolean("value"))
        assertEquals(1, boolJson.getInt("rawByteLength"))
        assertTrue(boolJson.getJSONObject("candidates").getBoolean("bool"))
        assertEquals(1, boolJson.getJSONObject("candidates").getInt("int32"))

        val intBytes =
            ByteBuffer
                .allocate(4)
                .order(ByteOrder.LITTLE_ENDIAN)
                .putInt(123456)
                .array()
        val intEntry = MmkvRawDecoder.decodeEntry("count", intBytes)
        val intJson = intEntry.toJson()
        assertEquals("INT", intJson.getString("valueType"))
        assertEquals(123456, intJson.getInt("value"))
        assertEquals(4, intJson.getInt("rawByteLength"))
        assertEquals(123456, intJson.getJSONObject("candidates").getInt("int32"))
        assertEquals(123456L, intJson.getJSONObject("candidates").getLong("int64"))
        assertTrue(intJson.getJSONObject("candidates").has("float"))

        val doubleBytes =
            ByteBuffer
                .allocate(8)
                .order(ByteOrder.LITTLE_ENDIAN)
                .putDouble(3.14159)
                .array()
        val doubleEntry = MmkvRawDecoder.decodeEntry("pi", doubleBytes)
        val doubleJson = doubleEntry.toJson()
        assertEquals("LONG", doubleJson.getString("valueType"))
        assertEquals(8, doubleJson.getInt("rawByteLength"))
        assertEquals(3.14159, doubleJson.getJSONObject("candidates").getDouble("double"), 0.00001)

        val binaryBytes = byteArrayOf(0xFF.toByte(), 0xFE.toByte(), 0x00, 0x01, 0x02)
        val binEntry = MmkvRawDecoder.decodeEntry("raw_blob", binaryBytes)
        val binJson = binEntry.toJson()
        assertEquals("BYTES", binJson.getString("valueType"))
        assertEquals("<MMKV 5 bytes: 0xfffe000102>", binJson.getString("value"))
        assertFalse(binJson.getJSONObject("candidates").has("utf8"))

        // Native fallback when decodeBytes() returns null for MMKV protobuf varints
        val nativeEntry =
            MmkvRawDecoder.decodeEntry(
                key = "retries",
                rawBytes = null,
                nativeFallback =
                    MmkvRawDecoder.NativeFallbackValues(
                        actualByteSize = 1,
                        int32 = 7,
                        int64 = 7L,
                        boolValue = true,
                    ),
            )
        val nativeJson = nativeEntry.toJson()
        assertEquals(MmkvRawDecoder.TYPE_HINT_RAW_MMKV, nativeJson.getString("typeHint"))
        assertEquals(1, nativeJson.getInt("rawByteLength"))
        assertEquals(7, nativeJson.getJSONObject("candidates").getInt("int32"))
        assertEquals(7L, nativeJson.getJSONObject("candidates").getLong("int64"))
    }

    @Test
    fun mmkvAbsentAndUninitialized_degradesGracefullyWithoutCrash() {
        // Absent from JVM test classpath -> discoverMmkvStoreNames() returns emptyList()
        val runtimeModule = KvProbeModule(context = null, registeredDataStoresProvider = { emptyMap() })
        assertEquals(emptyList<String>(), runtimeModule.discoverMmkvStoreNames())

        val listTool = findTool(runtimeModule, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val absentStores =
            JSONObject(listTool.handler.execute(JSONObject().put("engine", "MMKV")).text)
                .getJSONArray("stores")
        assertEquals(1, absentStores.length())
        assertFalse(absentStores.getJSONObject(0).getBoolean("available"))
        assertTrue(absentStores.getJSONObject(0).getString("note").contains("UNAVAILABLE"))

        // Simulated uninitialized MMKV state (MMKV.getRootDir() == null -> never calls MMKV.initialize())
        val uninitializedAdapter =
            KvProbeModule.UnavailableKvAdapter(
                engine = KvEngine.MMKV,
                note = MmkvKvBridge.NOTE_NOT_INITIALIZED,
            )
        val uninitModule = KvProbeModule(adapters = mapOf(KvEngine.MMKV to uninitializedAdapter))
        val uninitListTool = findTool(uninitModule, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val uninitStores =
            JSONObject(uninitListTool.handler.execute(JSONObject().put("engine", "MMKV")).text)
                .getJSONArray("stores")
        assertEquals(1, uninitStores.length())
        assertEquals("MMKV", uninitStores.getJSONObject(0).getString("engine"))
        assertFalse(uninitStores.getJSONObject(0).getBoolean("available"))
        assertEquals("MMKV not initialized yet", uninitStores.getJSONObject(0).getString("note"))

        val readErr =
            uninitListTool.handler.execute(
                JSONObject().put("engine", "MMKV").put("storeName", "mmkv.default"),
            )
        assertTrue(readErr.isError)
        assertEquals(KvSupport.ERR_ENGINE_UNAVAILABLE, JSONObject(readErr.text).getString("errorCode"))
    }

    @Test
    fun kvProbeModule_validatesRequiredArguments() {
        val module = KvProbeModule(context = null, registeredDataStoresProvider = { emptyMap() })
        val listTool = findTool(module, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val mutateTool = findTool(module, KvProbeModule.TOOL_MUTATE_ENTRY)

        val missingEngine = listTool.handler.execute(JSONObject().put("storeName", "auth"))
        assertTrue(missingEngine.isError)
        assertEquals(KvSupport.ERR_INVALID_ARGUMENT, JSONObject(missingEngine.text).getString("errorCode"))

        val badEngine = listTool.handler.execute(JSONObject().put("engine", "REDIS"))
        assertTrue(badEngine.isError)
        assertEquals(KvSupport.ERR_INVALID_ARGUMENT, JSONObject(badEngine.text).getString("errorCode"))

        val badType =
            mutateTool.handler.execute(
                JSONObject()
                    .put("engine", "SP")
                    .put("storeName", "auth")
                    .put("action", "SET")
                    .put("key", "count")
                    .put("valueType", "INT")
                    .put("value", "not-an-int"),
            )
        assertTrue(badType.isError)
        assertEquals(KvSupport.ERR_INVALID_ARGUMENT, JSONObject(badType.text).getString("errorCode"))
    }

    private fun findTool(
        module: KvProbeModule,
        name: String,
    ): McpTool = module.tools().first { it.name == name }
}
