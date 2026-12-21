package io.droidxray.internal.probes.files

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.file.Files
import java.util.Base64

class FilesProbeModuleTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    private fun createModule(): Triple<File, File, FilesProbeModule> {
        val appData = tempFolder.newFolder("sandbox_app")
        val filesDir = File(appData, "files").apply { mkdirs() }
        val cacheDir = File(appData, "cache").apply { mkdirs() }
        val roots = SandboxRootsProvider.fromDirectories(filesDir = filesDir, cacheDir = cacheDir)
        return Triple(appData, filesDir, FilesProbeModule(roots))
    }

    @Test
    fun `exposes fs_list_or_read and fs_write_or_delete tools with expected annotations`() {
        val (_, _, module) = createModule()
        val tools = module.tools().associateBy { it.name }

        assertEquals(setOf("fs_list_or_read", "fs_write_or_delete"), tools.keys)
        assertEquals(true, tools.getValue("fs_list_or_read").annotations.readOnlyHint)
        assertEquals(false, tools.getValue("fs_write_or_delete").annotations.readOnlyHint)
        assertEquals(true, tools.getValue("fs_write_or_delete").annotations.destructiveHint)
    }

    @Test
    fun `lists directories sorted dirs-first then name with exact metadata`() {
        val (_, filesDir, module) = createModule()
        File(filesDir, "zebra.txt").writeText("z")
        File(filesDir, "alpha.json").writeText("{\"ok\":true}")
        File(filesDir, "b_dir").mkdirs()
        File(filesDir, "a_dir").mkdirs()

        val result =
            module.executeListOrRead(
                JsonHelpers.obj {
                    put("root", "files")
                },
            )
        assertFalse(result.isError)
        val json = JSONObject(result.text)
        assertEquals("files", json.getString("root"))
        assertEquals("", json.getString("relativePath"))
        assertEquals("directory", json.getString("kind"))

        val entries = json.getJSONArray("entries")
        assertEquals(4, entries.length())
        assertEquals("a_dir", entries.getJSONObject(0).getString("name"))
        assertTrue(entries.getJSONObject(0).getBoolean("isDirectory"))
        assertEquals("b_dir", entries.getJSONObject(1).getString("name"))
        assertTrue(entries.getJSONObject(1).getBoolean("isDirectory"))
        assertEquals("alpha.json", entries.getJSONObject(2).getString("name"))
        assertFalse(entries.getJSONObject(2).getBoolean("isDirectory"))
        assertEquals(11L, entries.getJSONObject(2).getLong("sizeBytes"))
        assertEquals("zebra.txt", entries.getJSONObject(3).getString("name"))
    }

    @Test
    fun `paginates UTF-8 text files cleanly without splitting multi-byte characters`() {
        val (_, filesDir, module) = createModule()
        val text = "Hello世界!DroidXRay测试🚀End"
        File(filesDir, "utf8.txt").writeText(text, Charsets.UTF_8)

        val rebuilt = StringBuilder()
        var offset = 0L
        var pages = 0
        while (true) {
            val result =
                module.executeListOrRead(
                    JsonHelpers.obj {
                        put("root", "files")
                        put("relativePath", "utf8.txt")
                        put("offsetBytes", offset)
                        put("maxBytes", 7)
                    },
                )
            assertFalse(result.isError)
            val json = JSONObject(result.text)
            assertEquals("file", json.getString("kind"))
            assertFalse(json.getBoolean("isBinary"))
            assertEquals("utf-8", json.getString("encoding"))
            rebuilt.append(json.getString("content"))
            pages++
            if (!json.getBoolean("truncated")) {
                assertTrue(json.isNull("nextOffsetBytes"))
                break
            }
            val nextOffset = json.getLong("nextOffsetBytes")
            assertTrue("Pagination must advance forward", nextOffset > offset)
            offset = nextOffset
        }

        assertTrue("Expected multiple pages", pages >= 3)
        assertEquals(text, rebuilt.toString())
    }

    @Test
    fun `detects binary files and returns bounded hex preview with ASCII hint`() {
        val (_, filesDir, module) = createModule()
        val binary = ByteArray(400) { idx -> (idx % 256).toByte() }
        // Standard PNG header bytes
        binary[0] = 0x89.toByte()
        binary[1] = 'P'.code.toByte()
        binary[2] = 'N'.code.toByte()
        binary[3] = 'G'.code.toByte()
        binary[4] = 0x00
        File(filesDir, "icon.png").writeBytes(binary)

        val result =
            module.executeListOrRead(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "icon.png")
                },
            )
        assertFalse(result.isError)
        val json = JSONObject(result.text)
        assertEquals("file", json.getString("kind"))
        assertTrue(json.getBoolean("isBinary"))
        assertEquals("hex-preview", json.getString("encoding"))
        assertEquals(400L, json.getLong("sizeBytes"))
        assertEquals(256, json.getInt("returnedBytes"))
        assertTrue(json.getBoolean("truncated"))
        assertTrue(json.getString("content").startsWith("0000: 89 50 4e 47 00"))
        assertTrue(json.getString("content").contains(".PNG."))
    }

    @Test
    fun `writes text and base64 files creates parent dirs enforces size cap and deletes safely`() {
        val (_, filesDir, module) = createModule()

        val writeText =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "nested/config/flags.json")
                    put("action", "WRITE_TEXT")
                    put("content", "{\"dark\":true}")
                },
            )
        assertFalse(writeText.isError)
        val writeTextJson = JSONObject(writeText.text)
        assertTrue(writeTextJson.getBoolean("success"))
        assertEquals(13, writeTextJson.getInt("bytesWritten"))
        assertEquals("{\"dark\":true}", File(filesDir, "nested/config/flags.json").readText())

        val payloadBytes = byteArrayOf(0x00, 0x01, 0x7F, 0x42, 0x55)
        val writeBase64 =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "nested/bin.dat")
                    put("action", "WRITE_BASE64")
                    put("content", Base64.getEncoder().encodeToString(payloadBytes))
                },
            )
        assertFalse(writeBase64.isError)
        assertArrayEquals(payloadBytes, File(filesDir, "nested/bin.dat").readBytes())

        // Rejects writes exceeding 512 KB single-write cap
        val oversized = "A".repeat(FilesProbeModule.MAX_SINGLE_WRITE_BYTES + 1)
        val tooLarge =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "nested/huge.txt")
                    put("action", "WRITE_TEXT")
                    put("content", oversized)
                },
            )
        assertTrue(tooLarge.isError)
        assertEquals(FilesProbeModule.ERR_PAYLOAD_TOO_LARGE, JSONObject(tooLarge.text).getString("errorCode"))
        assertFalse(File(filesDir, "nested/huge.txt").exists())

        // Refuses deleting non-empty directory
        val deleteNonEmpty =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "nested")
                    put("action", "DELETE")
                },
            )
        assertTrue(deleteNonEmpty.isError)
        assertEquals(FilesProbeModule.ERR_DIRECTORY_NOT_EMPTY, JSONObject(deleteNonEmpty.text).getString("errorCode"))

        // Delete files then empty directories succeeds
        assertFalse(
            module
                .executeWriteOrDelete(
                    JsonHelpers.obj {
                        put("root", "files")
                        put("relativePath", "nested/config/flags.json")
                        put("action", "DELETE")
                    },
                ).isError,
        )
        assertFalse(
            module
                .executeWriteOrDelete(
                    JsonHelpers.obj {
                        put("root", "files")
                        put("relativePath", "nested/config")
                        put("action", "DELETE")
                    },
                ).isError,
        )
        assertFalse(File(filesDir, "nested/config").exists())
    }

    @Test
    fun `G-SEC-01 end-to-end tool calls deny traversal symlinks and managed db writes`() {
        val (appData, filesDir, module) = createModule()
        val sharedPrefs = File(appData, "shared_prefs").apply { mkdirs() }
        val authXml = File(sharedPrefs, "auth.xml").apply { writeText("original-auth") }

        val outside = tempFolder.newFolder("outside_e2e")
        val secret = File(outside, "secret.key").apply { writeText("never-touch") }
        Files.createSymbolicLink(File(filesDir, "link_secret").toPath(), secret.toPath())

        val traversalRead =
            module.executeListOrRead(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "../../shared_prefs/auth.xml")
                },
            )
        assertTrue(traversalRead.isError)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, JSONObject(traversalRead.text).getString("errorCode"))

        val symlinkWrite =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "link_secret")
                    put("action", "WRITE_TEXT")
                    put("content", "tampered")
                },
            )
        assertTrue(symlinkWrite.isError)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, JSONObject(symlinkWrite.text).getString("errorCode"))
        assertEquals("never-touch", secret.readText())
        assertEquals("original-auth", authXml.readText())

        val dbWrite =
            module.executeWriteOrDelete(
                JsonHelpers.obj {
                    put("root", "files")
                    put("relativePath", "databases/app.db")
                    put("action", "WRITE_TEXT")
                    put("content", "corrupt")
                },
            )
        assertTrue(dbWrite.isError)
        assertEquals(SandboxPathGuard.ERR_PATH_TRAVERSAL_DENIED, JSONObject(dbWrite.text).getString("errorCode"))
        assertFalse(File(filesDir, "databases/app.db").exists())
    }
}
