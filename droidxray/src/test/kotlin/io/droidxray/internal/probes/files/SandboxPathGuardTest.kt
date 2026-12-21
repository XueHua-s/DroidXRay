package io.droidxray.internal.probes.files

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.file.Files

class SandboxPathGuardTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    private fun createSandbox(): Pair<File, SandboxRootsProvider> {
        val appData = tempFolder.newFolder("app_data")
        val filesDir = File(appData, "files").apply { mkdirs() }
        val cacheDir = File(appData, "cache").apply { mkdirs() }
        val sharedPrefs = File(appData, "shared_prefs").apply { mkdirs() }
        File(sharedPrefs, "auth.xml").writeText("<map><string name=\"token\">secret</string></map>")
        return appData to SandboxRootsProvider.fromDirectories(filesDir = filesDir, cacheDir = cacheDir)
    }

    @Test
    fun `G-SEC-01 blocks parent directory traversal to shared_prefs on read and write`() {
        val (appData, roots) = createSandbox()
        val authFile = File(appData, "shared_prefs/auth.xml")
        val originalContent = authFile.readText()

        val readResult = SandboxPathGuard.resolveForRead(roots, "files", "../../shared_prefs/auth.xml")
        assertTrue(readResult is SandboxPathResult.Denied)
        val readDenied = readResult as SandboxPathResult.Denied
        assertEquals(403, readDenied.httpStatus)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, readDenied.errorCode)

        val writeResult = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "../shared_prefs/auth.xml")
        assertTrue(writeResult is SandboxPathResult.Denied)
        val writeDenied = writeResult as SandboxPathResult.Denied
        assertEquals(403, writeDenied.httpStatus)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, writeDenied.errorCode)
        assertEquals(originalContent, authFile.readText())
    }

    @Test
    fun `G-SEC-01 blocks real symlink inside filesDir pointing outside sandbox`() {
        val (_, roots) = createSandbox()
        val filesDir = roots.resolveRoot("files")!!
        val outsideDir = tempFolder.newFolder("outside_secrets")
        val outsideSecret = File(outsideDir, "secret.txt").apply { writeText("top-secret") }

        val fileLink = File(filesDir, "escape_file.txt")
        Files.createSymbolicLink(fileLink.toPath(), outsideSecret.toPath())

        val readResult = SandboxPathGuard.resolveForRead(roots, "files", "escape_file.txt")
        assertTrue(readResult is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (readResult as SandboxPathResult.Denied).errorCode)

        val writeResult = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "escape_file.txt")
        assertTrue(writeResult is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (writeResult as SandboxPathResult.Denied).errorCode)
        assertEquals("top-secret", outsideSecret.readText())
    }

    @Test
    fun `G-SEC-01 blocks symlinked directory and dangling symlink pointing outside sandbox`() {
        val (_, roots) = createSandbox()
        val filesDir = roots.resolveRoot("files")!!
        val outsideDir = tempFolder.newFolder("outside_target")

        val dirLink = File(filesDir, "escape_dir")
        Files.createSymbolicLink(dirLink.toPath(), outsideDir.toPath())

        val nestedWrite = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "escape_dir/sub/pwn.txt")
        assertTrue(nestedWrite is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (nestedWrite as SandboxPathResult.Denied).errorCode)
        assertFalse(File(outsideDir, "sub/pwn.txt").exists())

        val danglingTarget = File(outsideDir, "does_not_exist_yet.txt")
        val danglingLink = File(filesDir, "dangling.txt")
        Files.createSymbolicLink(danglingLink.toPath(), danglingTarget.toPath())

        val danglingWrite = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "dangling.txt")
        assertTrue(danglingWrite is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (danglingWrite as SandboxPathResult.Denied).errorCode)
    }

    @Test
    fun `blocks null byte injection and managed databases or shared_prefs writes`() {
        val (_, roots) = createSandbox()

        val nullByte = SandboxPathGuard.resolveForRead(roots, "files", "safe.txt\u0000.json")
        assertTrue(nullByte is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (nullByte as SandboxPathResult.Denied).errorCode)

        val dbWrite = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "databases/app.db")
        assertTrue(dbWrite is SandboxPathResult.Denied)
        assertEquals(403, (dbWrite as SandboxPathResult.Denied).httpStatus)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, dbWrite.errorCode)

        val spWrite = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "shared_prefs/auth.xml")
        assertTrue(spWrite is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (spWrite as SandboxPathResult.Denied).errorCode)

        val rootDelete = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", ".")
        assertTrue(rootDelete is SandboxPathResult.Denied)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, (rootDelete as SandboxPathResult.Denied).errorCode)
    }

    @Test
    fun `validates root names availability and normalizes safe internal paths`() {
        val (_, roots) = createSandbox()

        val unknownRoot = SandboxPathGuard.resolveForRead(roots, "system", "foo.txt")
        assertTrue(unknownRoot is SandboxPathResult.Denied)
        assertEquals(400, (unknownRoot as SandboxPathResult.Denied).httpStatus)

        val unavailableRoot = SandboxPathGuard.resolveForRead(roots, "external_files", "")
        assertTrue(unavailableRoot is SandboxPathResult.Denied)
        assertEquals(404, (unavailableRoot as SandboxPathResult.Denied).httpStatus)
        assertEquals(SandboxPathGuard.ERR_ROOT_UNAVAILABLE, unavailableRoot.errorCode)

        val validNested = SandboxPathGuard.resolveForWriteOrDelete(roots, "files", "a/../configs/flags.json")
        assertTrue(validNested is SandboxPathResult.Allowed)
        assertEquals("configs/flags.json", (validNested as SandboxPathResult.Allowed).normalizedRelativePath)
    }
}
