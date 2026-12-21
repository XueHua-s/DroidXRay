package io.droidxray.internal.probes.kv

import com.tencent.mmkv.MMKV
import io.droidxray.internal.util.SafeCatcher
import java.io.File

/**
 * Isolated Tencent MMKV bridge. This is the ONLY file in `probes.kv` that imports
 * `com.tencent.mmkv.MMKV`, loaded only after `ClassPresenceGate` confirms availability.
 *
 * Guardrail (docs/06 §3.3): NEVER calls `MMKV.initialize()`. If `MMKV.getRootDir()` is null or
 * blank, reports `available = false` with `"MMKV not initialized yet"`.
 */
internal class MmkvKvBridge : KvEngineAdapter {
    override val engine: KvEngine = KvEngine.MMKV

    internal fun discoverStoreNames(): List<String> {
        val rootDir = currentRootDir() ?: return emptyList()
        return SafeCatcher.runIsolatedOrDefault(emptyList()) {
            MmkvRawDecoder.filterStoreIds(File(rootDir).listFiles())
        }
    }

    override fun listStores(): List<KvStoreInfo> {
        val rootDir = currentRootDir()
        if (rootDir == null) {
            return listOf(
                KvStoreInfo(
                    engine = KvEngine.MMKV,
                    storeName = "",
                    available = false,
                    entryCount = 0,
                    note = NOTE_NOT_INITIALIZED,
                ),
            )
        }
        val ids =
            SafeCatcher.runIsolatedOrDefault(emptyList()) {
                MmkvRawDecoder.filterStoreIds(File(rootDir).listFiles())
            }
        val stores = ArrayList<KvStoreInfo>(ids.size)
        for (id in ids) {
            val opened = openMmkv(id)
            if (opened == null) {
                stores.add(
                    KvStoreInfo(
                        engine = KvEngine.MMKV,
                        storeName = id,
                        available = false,
                        entryCount = 0,
                        note = "Unable to open MMKV store '$id'",
                    ),
                )
            } else {
                val count = SafeCatcher.runIsolatedOrDefault(0) { opened.allKeys()?.size ?: 0 }
                stores.add(
                    KvStoreInfo(
                        engine = KvEngine.MMKV,
                        storeName = id,
                        available = true,
                        entryCount = count,
                    ),
                )
            }
        }
        return stores
    }

    override fun listKeys(
        storeName: String,
        keyContains: String?,
        offset: Int,
        limit: Int,
    ): KvAdapterResult<KvKeysPage> {
        if (currentRootDir() == null) {
            return KvAdapterResult.fail(KvSupport.ERR_ENGINE_UNAVAILABLE, NOTE_NOT_INITIALIZED)
        }
        val mmkv =
            openMmkv(storeName)
                ?: return KvAdapterResult.fail(
                    code = KvSupport.ERR_STORE_NOT_FOUND,
                    message = "Unable to open MMKV store '$storeName'.",
                )
        return SafeCatcher
            .runIsolated {
                val keys = mmkv.allKeys().orEmpty()
                val entries = ArrayList<KvEntry>(keys.size)
                for (key in keys) {
                    entries.add(readKeyEntry(mmkv, key))
                }
                KvSupport.paginateEntries(
                    engine = KvEngine.MMKV,
                    storeName = storeName,
                    allEntries = entries,
                    keyContains = keyContains,
                    offset = offset,
                    limit = limit,
                )
            }.fold(
                onSuccess = { page -> KvAdapterResult.ok(page) },
                onFailure = { err ->
                    KvAdapterResult.fail(
                        code = KvSupport.ERR_KV_OPERATION_FAILED,
                        message = "Failed to read MMKV store '$storeName'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )
    }

    override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> {
        if (currentRootDir() == null) {
            return KvAdapterResult.fail(KvSupport.ERR_ENGINE_UNAVAILABLE, NOTE_NOT_INITIALIZED)
        }
        val mmkv =
            openMmkv(request.storeName)
                ?: return KvAdapterResult.fail(
                    code = KvSupport.ERR_STORE_NOT_FOUND,
                    message = "Unable to open MMKV store '${request.storeName}'.",
                )
        return SafeCatcher
            .runIsolated {
                when (request.action) {
                    KvAction.SET -> encodeTypedValue(mmkv, request)
                    KvAction.REMOVE -> mmkv.removeValueForKey(requireNotNull(request.key))
                    KvAction.CLEAR_STORE -> mmkv.clearAll()
                }
            }.fold(
                onSuccess = { KvAdapterResult.ok(Unit) },
                onFailure = { err ->
                    KvAdapterResult.fail(
                        code = KvSupport.ERR_KV_OPERATION_FAILED,
                        message = "Failed to mutate MMKV store '${request.storeName}'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )
    }

    private fun currentRootDir(): String? =
        SafeCatcher
            .runIsolatedOrNull { MMKV.getRootDir() }
            ?.takeIf { it.isNotBlank() }

    private fun openMmkv(storeName: String): MMKV? =
        SafeCatcher.runIsolatedOrNull {
            MMKV.mmkvWithID(storeName, MMKV.SINGLE_PROCESS_MODE)
        } ?: SafeCatcher.runIsolatedOrNull {
            MMKV.mmkvWithID(storeName, MMKV.MULTI_PROCESS_MODE)
        }

    private fun readKeyEntry(
        mmkv: MMKV,
        key: String,
    ): KvEntry {
        val rawBytes = SafeCatcher.runIsolatedOrNull { mmkv.decodeBytes(key) }
        val actualSize = SafeCatcher.runIsolatedOrDefault(rawBytes?.size ?: 0) { mmkv.getValueActualSize(key) }
        val fallback =
            MmkvRawDecoder.NativeFallbackValues(
                actualByteSize = actualSize,
                utf8 = SafeCatcher.runIsolatedOrNull { mmkv.decodeString(key, null) },
                int32 = SafeCatcher.runIsolatedOrNull { mmkv.decodeInt(key) },
                int64 = SafeCatcher.runIsolatedOrNull { mmkv.decodeLong(key) },
                floatValue = SafeCatcher.runIsolatedOrNull { mmkv.decodeFloat(key) },
                doubleValue = SafeCatcher.runIsolatedOrNull { mmkv.decodeDouble(key) },
                boolValue = SafeCatcher.runIsolatedOrNull { mmkv.decodeBool(key) },
            )
        return MmkvRawDecoder.decodeEntry(
            key = key,
            rawBytes = rawBytes,
            nativeFallback = fallback,
        )
    }

    @Suppress("UNCHECKED_CAST")
    private fun encodeTypedValue(
        mmkv: MMKV,
        request: KvMutationRequest,
    ) {
        val key = requireNotNull(request.key)
        val valueType = requireNotNull(request.valueType)
        val value = requireNotNull(request.typedValue)
        val ok =
            when (valueType) {
                KvValueType.STRING -> mmkv.encode(key, value as String)
                KvValueType.INT -> mmkv.encode(key, value as Int)
                KvValueType.LONG -> mmkv.encode(key, value as Long)
                KvValueType.FLOAT -> mmkv.encode(key, value as Float)
                KvValueType.DOUBLE -> mmkv.encode(key, value as Double)
                KvValueType.BOOLEAN -> mmkv.encode(key, value as Boolean)
                KvValueType.STRING_SET -> mmkv.encode(key, LinkedHashSet(value as Set<String>))
            }
        check(ok) { "MMKV.encode() returned false for key '$key'." }
    }

    internal companion object {
        internal const val NOTE_NOT_INITIALIZED: String = "MMKV not initialized yet"
    }
}
