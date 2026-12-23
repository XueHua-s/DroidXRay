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
            filesDir = SafeCatcher.runIsolatedOrNull { context.filesDir },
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
        RootScanner(PREFIX_FILES, maxDepth, maxEntriesPerRoot, seenPaths, results).scan(filesDir)
        RootScanner(PREFIX_APP_FLUTTER, maxDepth, maxEntriesPerRoot, seenPaths, results).scan(appFlutterDir)
        return results
    }

    internal fun resolve(
        context: Context,
        dbName: String,
    ): File? {
        if (!isSafeDatabaseName(dbName) || SqliteValueFormatter.isAuxDatabaseFile(dbName)) {
            return null
        }
        val isBare = '/' !in dbName
        val isFiles = dbName.startsWith("$PREFIX_FILES/")
        return resolve(
            databasesDir = if (isBare) safeDatabasesDir(context) else null,
            filesDir = if (isFiles) SafeCatcher.runIsolatedOrNull { context.filesDir } else null,
            appFlutterDir = if (!isBare && !isFiles) resolveAppFlutterDir(context) else null,
            dbName = dbName,
            databaseNames = if (isBare) safeDatabaseList(context) else null,
            maxDepth = DEFAULT_MAX_DEPTH,
        )
    }

    internal fun resolve(
        databasesDir: File?,
        filesDir: File?,
        appFlutterDir: File?,
        dbName: String,
        databaseNames: Array<String>?,
        maxDepth: Int,
    ): File? {
        if (!isSafeDatabaseName(dbName) || SqliteValueFormatter.isAuxDatabaseFile(dbName)) {
            return null
        }
        return when {
            '/' !in dbName -> resolveStandardDatabase(databasesDir, databaseNames, dbName)
            dbName.startsWith("$PREFIX_FILES/") ->
                resolvePrefixedDatabase(filesDir, PREFIX_FILES, dbName, maxDepth)
            dbName.startsWith("$PREFIX_APP_FLUTTER/") ->
                resolvePrefixedDatabase(appFlutterDir, PREFIX_APP_FLUTTER, dbName, maxDepth)
            else -> null
        }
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

    private fun collectStandardDatabases(
        databasesDir: File?,
        databaseNames: Array<String>?,
        seenPaths: MutableSet<String>,
        results: MutableMap<String, File>,
    ) {
        val dbRoot = canonicalDirectoryOrNull(databasesDir) ?: return
        val names = databaseNames ?: SafeCatcher.runIsolatedOrNull { dbRoot.list() } ?: return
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
        val names = databaseNames ?: SafeCatcher.runIsolatedOrNull { dbRoot.list() } ?: return null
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
        val valid =
            canonical.isFile &&
                canonical.path.startsWith(rootPrefix) &&
                !SqliteValueFormatter.isAuxDatabaseFile(canonical.name)
        return canonical.takeIf { valid }
    }

    private fun resolvePrefixedDatabase(
        rootDir: File?,
        prefixName: String,
        dbName: String,
        maxDepth: Int,
    ): File? {
        val relPath = dbName.substring(prefixName.length + 1)
        val depthAllowed = maxDepth >= 0 && relPath.count { it == '/' } <= maxDepth
        val rootCanonical = if (depthAllowed) canonicalDirectoryOrNull(rootDir) else null
        val canonical = if (rootCanonical != null) canonicalFileOrNull(File(rootCanonical, relPath)) else null
        if (rootCanonical == null || canonical == null) {
            return null
        }
        val rootPrefix = canonicalDirPrefix(rootCanonical)
        val inRoot = canonical.isFile && canonical.path.startsWith(rootPrefix)
        val nonAux = inRoot && !SqliteValueFormatter.isAuxDatabaseFile(canonical.name)
        return canonical.takeIf { nonAux && normalizedRelativePath(rootPrefix, it) == relPath && hasSqliteHeader(it) }
    }

    private fun canonicalFileOrNull(file: File): File? = SafeCatcher.runIsolatedOrNull { file.canonicalFile }

    private fun canonicalDirectoryOrNull(dir: File?): File? {
        val file = dir ?: return null
        return canonicalFileOrNull(file)?.takeIf { it.isDirectory }
    }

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

    private fun normalizedRelativePath(
        rootPrefix: String,
        canonicalEntry: File,
    ): String {
        val rawRelative = canonicalEntry.path.substring(rootPrefix.length)
        return if (File.separatorChar == '/') rawRelative else rawRelative.replace(File.separatorChar, '/')
    }

    private class RootScanner(
        private val prefixName: String,
        private val maxDepth: Int,
        private val maxEntries: Int,
        private val seenPaths: MutableSet<String>,
        private val results: MutableMap<String, File>,
    ) {
        private val queue: ArrayDeque<File> = ArrayDeque()
        private val visitedDirs: HashSet<String> = HashSet()
        private var visitedEntries: Int = 0

        fun scan(rootDir: File?) {
            val rootCanonical = canonicalDirectoryOrNull(rootDir) ?: return
            if (maxDepth < 0 || maxEntries <= 0) {
                return
            }
            val rootPrefix = canonicalDirPrefix(rootCanonical)
            queue.addLast(rootCanonical)
            visitedDirs.add(rootCanonical.path)
            var depth = 0
            while (queue.isNotEmpty() && depth <= maxDepth && visitedEntries < maxEntries) {
                val levelCount = queue.size
                for (i in 0 until levelCount) {
                    if (visitedEntries < maxEntries) {
                        inspectDir(queue.removeFirst(), depth, rootPrefix)
                    }
                }
                depth++
            }
        }

        private fun inspectDir(
            dir: File,
            depth: Int,
            rootPrefix: String,
        ) {
            val children = SafeCatcher.runIsolatedOrNull { dir.listFiles() } ?: return
            Arrays.sort(children)
            for (child in children) {
                if (visitedEntries >= maxEntries) {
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
            val normalized = normalizedRelativePath(rootPrefix, canonical)
            val slashDepth = normalized.count { it == '/' }
            if (canonical.isDirectory) {
                val canonicalDirDepth = slashDepth + 1
                if (depth < maxDepth && canonicalDirDepth <= maxDepth && visitedDirs.add(canonical.path)) {
                    queue.addLast(canonical)
                }
                return
            }
            if (slashDepth <= maxDepth) {
                tryRecordFile(child, canonical, normalized)
            }
        }

        private fun tryRecordFile(
            child: File,
            canonical: File,
            normalizedRelPath: String,
        ) {
            if (!canonical.isFile ||
                SqliteValueFormatter.isAuxDatabaseFile(child.name) ||
                SqliteValueFormatter.isAuxDatabaseFile(canonical.name)
            ) {
                return
            }
            val dbName = "$prefixName/$normalizedRelPath"
            if (!isSafeDatabaseName(dbName) || !hasSqliteHeader(canonical)) {
                return
            }
            if (seenPaths.add(canonical.path) && dbName !in results) {
                results[dbName] = canonical
            }
        }
    }
}
