package io.droidxray.internal.probes.kv

import android.content.Context
import android.content.SharedPreferences
import io.droidxray.internal.util.SafeCatcher
import java.io.File

/**
 * Always-available Android `SharedPreferences` adapter (`SP`).
 *
 * Discovers preference XML files under `<dataDir>/shared_prefs/<name>.xml`, reads typed values,
 * mutates synchronously via `commit()`, and rejects `DOUBLE` with `ERR_UNSUPPORTED_VALUE_TYPE`
 * per docs/06 §2.11.
 */
internal class SharedPreferencesKvAdapter internal constructor(
    private val sharedPrefsDirProvider: () -> File?,
    private val openPreferences: (String) -> SharedPreferences,
) : KvEngineAdapter {
    internal constructor(context: Context) : this(
        sharedPrefsDirProvider = {
            SafeCatcher.runIsolatedOrNull {
                val dataDir = context.applicationInfo?.dataDir
                if (dataDir.isNullOrBlank()) null else File(dataDir, SHARED_PREFS_DIR)
            }
        },
        openPreferences = { name ->
            context.getSharedPreferences(name, Context.MODE_PRIVATE)
        },
    )

    override val engine: KvEngine = KvEngine.SP

    override fun listStores(): List<KvStoreInfo> {
        val names = discoverStoreNames(sharedPrefsDirProvider())
        val stores = ArrayList<KvStoreInfo>(names.size)
        for (name in names) {
            val count =
                SafeCatcher.runIsolatedOrDefault(0) {
                    openPreferences(name).all.size
                }
            stores.add(
                KvStoreInfo(
                    engine = KvEngine.SP,
                    storeName = name,
                    available = true,
                    entryCount = count,
                ),
            )
        }
        return stores
    }

    override fun listKeys(
        storeName: String,
        keyContains: String?,
        offset: Int,
        limit: Int,
    ): KvAdapterResult<KvKeysPage> =
        SafeCatcher
            .runIsolated {
                val prefs = openPreferences(storeName)
                val rawMap = prefs.all
                val entries = ArrayList<KvEntry>(rawMap.size)
                for ((key, value) in rawMap) {
                    entries.add(toKvEntry(key, value))
                }
                KvSupport.paginateEntries(
                    engine = KvEngine.SP,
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
                        message = "Failed to read SharedPreferences store '$storeName'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )

    override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> {
        if (request.action == KvAction.SET && request.valueType == KvValueType.DOUBLE) {
            return KvAdapterResult.fail(
                code = KvSupport.ERR_UNSUPPORTED_VALUE_TYPE,
                message = UNSUPPORTED_DOUBLE_MESSAGE,
            )
        }
        return SafeCatcher
            .runIsolated {
                val prefs = openPreferences(request.storeName)
                val editor = prefs.edit()
                when (request.action) {
                    KvAction.SET -> applySet(editor, request)
                    KvAction.REMOVE -> editor.remove(requireNotNull(request.key))
                    KvAction.CLEAR_STORE -> editor.clear()
                }
                check(editor.commit()) { "SharedPreferences.Editor.commit() returned false." }
            }.fold(
                onSuccess = { KvAdapterResult.ok(Unit) },
                onFailure = { err ->
                    KvAdapterResult.fail(
                        code = KvSupport.ERR_KV_OPERATION_FAILED,
                        message = "Failed to mutate SharedPreferences store '${request.storeName}'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )
    }

    @Suppress("UNCHECKED_CAST")
    private fun applySet(
        editor: SharedPreferences.Editor,
        request: KvMutationRequest,
    ) {
        val key = requireNotNull(request.key)
        val valueType = requireNotNull(request.valueType)
        val value = requireNotNull(request.typedValue)
        when (valueType) {
            KvValueType.STRING -> editor.putString(key, value as String)
            KvValueType.INT -> editor.putInt(key, value as Int)
            KvValueType.LONG -> editor.putLong(key, value as Long)
            KvValueType.FLOAT -> editor.putFloat(key, value as Float)
            KvValueType.BOOLEAN -> editor.putBoolean(key, value as Boolean)
            KvValueType.STRING_SET -> editor.putStringSet(key, LinkedHashSet(value as Set<String>))
            KvValueType.DOUBLE -> throw UnsupportedOperationException(UNSUPPORTED_DOUBLE_MESSAGE)
        }
    }

    private fun toKvEntry(
        key: String,
        value: Any?,
    ): KvEntry {
        val type =
            when (value) {
                is String -> KvValueType.STRING.wireValue
                is Int -> KvValueType.INT.wireValue
                is Long -> KvValueType.LONG.wireValue
                is Float -> KvValueType.FLOAT.wireValue
                is Boolean -> KvValueType.BOOLEAN.wireValue
                is Set<*> -> KvValueType.STRING_SET.wireValue
                else -> KvValueType.STRING.wireValue
            }
        return KvEntry(key = key, valueType = type, value = value)
    }

    internal companion object {
        private const val SHARED_PREFS_DIR: String = "shared_prefs"
        private const val XML_SUFFIX: String = ".xml"
        internal const val UNSUPPORTED_DOUBLE_MESSAGE: String =
            "SharedPreferences does not natively support DOUBLE; use FLOAT/STRING or DATASTORE/MMKV"

        internal fun discoverStoreNames(sharedPrefsDir: File?): List<String> {
            if (sharedPrefsDir == null || !sharedPrefsDir.isDirectory) {
                return emptyList()
            }
            val names = sharedPrefsDir.list() ?: return emptyList()
            return names
                .asSequence()
                .filter { it.endsWith(XML_SUFFIX) && it.length > XML_SUFFIX.length }
                .map { it.removeSuffix(XML_SUFFIX) }
                .sorted()
                .toList()
        }
    }
}
