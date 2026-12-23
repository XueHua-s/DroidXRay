package io.droidxray.internal.probes.sqlite

import android.content.Context
import io.droidxray.internal.util.SafeCatcher
import java.io.File
import java.io.FileInputStream
import java.util.ArrayDeque
import java.util.Arrays
import java.util.TreeMap

/**
 * Shared SQLite auto-discovery across Android `/databases/`, `files/`, and Flutter `app_flutter/`.
 *
 * Keeps standard `/databases/` entries as bare filenames for 100% backward compatibility while
 * prefixing scanned files under `files/` and existing `app_flutter/` directories with
 * `files/<relPath>` and `app_flutter/<relPath>`. Every scanned entry is verified to stay within
 * its canonical root (blocking symlink escapes), skip SQLite auxiliary sidecars, and start with
 * the 16-byte `"SQLite format 3\u0000"` magic header.
 */
internal object SqliteFileDiscovery {
    internal const val PREFIX_FILES: String = "files"
    internal const val PREFIX_APP_FLUTTER: String = "app_flutter"
    internal const val DEFAULT_MAX_DEPTH: Int = 4
    internal const val DEFAULT_MAX_ENTRIES_PER_ROOT: Int = 500

    private val SQLITE_HEADER: ByteArray = "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII)

    internal fun isSafeDatabaseName(dbName: String): Boolean {
        if (dbName.isBlank() || dbName == "." || dbName.contains("..")) {
            return false
        }
        var hasSlash = false
        for (ch in dbName) {
            if (ch.code < 0x20 || ch == '\\' || ch == '"') {
                return false
            }
            if (ch == '/') {
                hasSlash = true
            }
        }
        return !hasSlash || isSafePrefixedPath(dbName)
    }

    internal fun hasSqliteHeader(file: File): Boolean {
        if (!file.isFile || file.length() < SQLITE_HEADER.size.toLong()) {
            return false
        }
        return SafeCatcher.runIsolatedOrDefault(false) {
            FileInputStream(file).use { input ->
                val buf = ByteArray(SQLITE_HEADER.size)
                var offset = 0
                while (offset < buf.size) {
                    val read = input.read(buf, offset, buf.size - offset)
                    if (read <= 0) {
                        return@runIsolatedOrDefault false
                    }
                    offset += read
                }
                buf.contentEquals(SQLITE_HEADER)
            }
        }
    }

    internal fun discover(context: Context): Map<String, File> =
        discover(
            databasesDir = safeDatabasesDir(context),
            filesDir = safeFilesDir(context),
            appFlutterDir = resolveAppFlutterDir(context),
            databaseNames = safeDatabaseList(context),
            maxDepth = DEFAULT_MAX_DEPTH,
            maxEntriesPerRoot = DEFAULT_MAX_ENTRIES_PER_ROOT,
        )

    internal fun discover(
        databasesDir: File?,
        filesDir: File?,
        appFlutterDir: File?,
        databaseNames: Array<String>?,
        maxDepth: Int,
        maxEntriesPerRoot: Int,
    ): Map<String, File> {
        val results = TreeMap<String, File>()
        val seenPaths = HashSet<String>()
        collectStandardDatabases(databasesDir, databaseNames, seenPaths, results)
        RootScanner(PREFIX_FILES, maxDepth, maxEntriesPerRoot, null, seenPaths, results).scan(filesDir)
        RootScanner(PREFIX_APP_FLUTTER, maxDepth, maxEntriesPerRoot, null, seenPaths, results).scan(appFlutterDir)
        return results
    }

    internal fun resolve(
        context: Context,
        dbName: String,
    ): File? {
        if (!isSafeDatabaseName(dbName) || SqliteValueFormatter.isAuxDatabaseFile(dbName)) {
            return null
        }
        return if ('/' !in dbName) {
            resolveStandardDatabase(safeDatabasesDir(context), safeDatabaseList(context), dbName)
        } else {
            val isFiles = dbName.startsWith("$PREFIX_FILES/")
            resolve(
                databasesDir = null,
                filesDir = if (isFiles) safeFilesDir(context) else null,
                appFlutterDir = if (isFiles) null else resolveAppFlutterDir(context),
                dbName = dbName,
                databaseNames = null,
                maxDepth = DEFAULT_MAX_DEPTH,
                maxEntriesPerRoot = DEFAULT_MAX_ENTRIES_PER_ROOT,
            )
        }
    }

    internal fun resolve(
        databasesDir: File?,
        filesDir: File?,
        appFlutterDir: File?,
        dbName: String,
        databaseNames: Array<String>?,
        maxDepth: Int,
        maxEntriesPerRoot: Int,
    ): File? {
        if (!isSafeDatabaseName(dbName) || SqliteValueFormatter.isAuxDatabaseFile(dbName)) {
            return null
        }
        if ('/' !in dbName) {
            return resolveStandardDatabase(databasesDir, databaseNames, dbName)
        }
        val rootDir: File?
        val prefix: String
        when {
            dbName.startsWith("$PREFIX_FILES/") -> {
                rootDir = filesDir
                prefix = PREFIX_FILES
            }
            dbName.startsWith("$PREFIX_APP_FLUTTER/") -> {
                rootDir = appFlutterDir
                prefix = PREFIX_APP_FLUTTER
            }
            else -> return null
        }
        val matches = HashMap<String, File>(1)
        RootScanner(prefix, maxDepth, maxEntriesPerRoot, dbName, HashSet(), matches).scan(rootDir)
        return matches[dbName]
    }

    internal fun resolveExistingAppFlutterDir(dataDir: File?): File? {
        val dataCanonical = canonicalDirectoryOrNull(dataDir) ?: return null
        val candidate = File(dataCanonical, PREFIX_APP_FLUTTER)
        if (!candidate.exists() || !candidate.isDirectory) {
            return null
        }
        val candidateCanonical = canonicalDirectoryOrNull(candidate) ?: return null
        val dataPrefix = canonicalDirPrefix(dataCanonical)
        return candidateCanonical.takeIf { it.path.startsWith(dataPrefix) }
    }

    private fun resolveAppFlutterDir(context: Context): File? {
        val dataDir =
            SafeCatcher.runIsolatedOrNull {
                val raw = context.applicationInfo?.dataDir
                if (!raw.isNullOrBlank()) File(raw) else context.filesDir?.parentFile
            }
        return resolveExistingAppFlutterDir(dataDir)
    }

    private fun safeDatabasesDir(context: Context): File? =
        SafeCatcher.runIsolatedOrNull {
            context.getDatabasePath("x").parentFile
        }

    private fun safeDatabaseList(context: Context): Array<String>? =
        SafeCatcher.runIsolatedOrNull {
            context.databaseList()
        }

    private fun safeFilesDir(context: Context): File? = SafeCatcher.runIsolatedOrNull { context.filesDir }

    private fun collectStandardDatabases(
        databasesDir: File?,
        databaseNames: Array<String>?,
        seenPaths: MutableSet<String>,
        results: MutableMap<String, File>,
    ) {
        val dbRoot = canonicalDirectoryOrNull(databasesDir) ?: return
        val names = databaseNames ?: safeListNames(dbRoot) ?: return
        val rootPrefix = canonicalDirPrefix(dbRoot)
        for (name in names) {
            val canonical = resolveStandardCandidate(dbRoot, rootPrefix, name)
            if (canonical != null && name !in results && seenPaths.add(canonical.path)) {
                results[name] = canonical
            }
        }
    }

    private fun resolveStandardDatabase(
        databasesDir: File?,
        databaseNames: Array<String>?,
        dbName: String,
    ): File? {
        val dbRoot = canonicalDirectoryOrNull(databasesDir) ?: return null
        val names = databaseNames ?: safeListNames(dbRoot) ?: return null
        if (dbName !in names) {
            return null
        }
        return resolveStandardCandidate(dbRoot, canonicalDirPrefix(dbRoot), dbName)
    }

    private fun resolveStandardCandidate(
        dbRoot: File,
        rootPrefix: String,
        name: String,
    ): File? {
        if ('/' in name || !isSafeDatabaseName(name) || SqliteValueFormatter.isAuxDatabaseFile(name)) {
            return null
        }
        val canonical = canonicalFileOrNull(File(dbRoot, name)) ?: return null
        return canonical.takeIf { it.isFile && it.path.startsWith(rootPrefix) }
    }

    private fun canonicalFileOrNull(file: File): File? = SafeCatcher.runIsolatedOrNull { file.canonicalFile }

    private fun canonicalDirectoryOrNull(dir: File?): File? {
        val file = dir ?: return null
        return canonicalFileOrNull(file)?.takeIf { it.isDirectory }
    }

    private fun safeListNames(dir: File): Array<String>? = SafeCatcher.runIsolatedOrNull { dir.list() }

    private fun isSafePrefixedPath(dbName: String): Boolean {
        val relStart =
            when {
                dbName.startsWith("$PREFIX_FILES/") -> PREFIX_FILES.length + 1
                dbName.startsWith("$PREFIX_APP_FLUTTER/") -> PREFIX_APP_FLUTTER.length + 1
                else -> return false
            }
        if (relStart >= dbName.length || dbName[dbName.length - 1] == '/') {
            return false
        }
        var segStart = relStart
        for (i in relStart..dbName.length) {
            if (i == dbName.length || dbName[i] == '/') {
                val segLen = i - segStart
                if (segLen == 0 || (segLen == 1 && dbName[segStart] == '.')) {
                    return false
                }
                segStart = i + 1
            }
        }
        return true
    }

    private fun canonicalDirPrefix(dirCanonical: File): String {
        val path = dirCanonical.path
        return if (path.endsWith(File.separator)) path else path + File.separator
    }

    private class RootScanner(
        private val prefixName: String,
        private val maxDepth: Int,
        private val maxEntries: Int,
        private val targetName: String?,
        private val seenPaths: MutableSet<String>,
        private val results: MutableMap<String, File>,
    ) {
        private val queue: ArrayDeque<File> = ArrayDeque()
        private val visitedDirs: HashSet<String> = HashSet()
        private var visitedEntries: Int = 0
        private var foundTarget: Boolean = false
        private val stopped: Boolean
            get() = foundTarget || visitedEntries >= maxEntries

        fun scan(rootDir: File?) {
            val rootCanonical = canonicalDirectoryOrNull(rootDir) ?: return
            if (maxDepth < 0 || maxEntries <= 0) {
                return
            }
            val rootPrefix = canonicalDirPrefix(rootCanonical)
            queue.addLast(rootCanonical)
            visitedDirs.add(rootCanonical.path)
            var depth = 0
            while (queue.isNotEmpty() && depth <= maxDepth && !stopped) {
                scanLevel(depth, rootPrefix)
                depth++
            }
        }

        private fun scanLevel(
            depth: Int,
            rootPrefix: String,
        ) {
            val levelCount = queue.size
            for (i in 0 until levelCount) {
                if (stopped) {
                    return
                }
                val dir = queue.removeFirst()
                val children = SafeCatcher.runIsolatedOrNull { dir.listFiles() }
                if (children != null) {
                    Arrays.sort(children)
                    inspectChildren(children, depth, rootPrefix)
                }
            }
        }

        private fun inspectChildren(
            children: Array<File>,
            depth: Int,
            rootPrefix: String,
        ) {
            for (child in children) {
                if (stopped) {
                    return
                }
                visitedEntries++
                inspectChild(child, depth, rootPrefix)
            }
        }

        private fun inspectChild(
            child: File,
            depth: Int,
            rootPrefix: String,
        ) {
            val canonical = canonicalFileOrNull(child) ?: return
            if (!canonical.path.startsWith(rootPrefix)) {
                return
            }
            if (canonical.isDirectory) {
                if (depth < maxDepth && visitedDirs.add(canonical.path)) {
                    queue.addLast(canonical)
                }
                return
            }
            tryRecordFile(child, canonical, rootPrefix)
        }

        private fun tryRecordFile(
            child: File,
            canonical: File,
            rootPrefix: String,
        ) {
            if (!canonical.isFile ||
                SqliteValueFormatter.isAuxDatabaseFile(child.name) ||
                SqliteValueFormatter.isAuxDatabaseFile(canonical.name)
            ) {
                return
            }
            val rawRelative = canonical.path.substring(rootPrefix.length)
            val normalized =
                if (File.separatorChar == '/') rawRelative else rawRelative.replace(File.separatorChar, '/')
            val dbName = "$prefixName/$normalized"
            val matchesTarget = targetName == null || dbName == targetName
            if (!matchesTarget || !isSafeDatabaseName(dbName) || !hasSqliteHeader(canonical)) {
                return
            }
            if (seenPaths.add(canonical.path) && dbName !in results) {
                results[dbName] = canonical
                if (targetName != null) {
                    foundTarget = true
                }
            }
        }
    }
}
