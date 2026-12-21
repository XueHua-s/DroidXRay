package io.droidxray.internal.probes.files

import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile

/**
 * Shared low-level sandbox filesystem I/O primitives reused by both [FilesProbeModule] and
 * `ConsoleFilesHttpHandler` (parent directory containment checks, atomic temp-file commits,
 * directory listing, and paginated text / binary hex-preview reads).
 */
internal object SandboxFileIo {
    internal fun listDirectory(
        rootName: String,
        normalizedRel: String,
        children: List<File>,
    ): McpToolResult {
        val sorted = children.sortedWith(compareBy<File>({ !it.isDirectory }, { it.name }))
        val entries = JSONArray()
        for (child in sorted) {
            val childRel = if (normalizedRel.isEmpty()) child.name else "$normalizedRel/${child.name}"
            entries.put(
                JsonHelpers.obj {
                    put("name", child.name)
                    put("relativePath", childRel)
                    put("isDirectory", child.isDirectory)
                    put("sizeBytes", if (child.isDirectory) 0L else child.length())
                    put("lastModifiedMs", child.lastModified())
                },
            )
        }
        val payload =
            JsonHelpers.obj {
                put("root", rootName)
                put("relativePath", normalizedRel)
                put("kind", "directory")
                put("entries", entries)
            }
        return McpToolResult.success(payload)
    }

    internal fun readFileSlice(
        resolved: SandboxPathResult.Allowed,
        offsetBytes: Long,
        maxBytes: Int,
    ): McpToolResult {
        val target = resolved.targetCanonical
        val sizeBytes = target.length()
        val lastModifiedMs = target.lastModified()

        RandomAccessFile(target, "r").use { raf ->
            val probeLen = sizeBytes.coerceAtMost(FileContentCodec.BINARY_PROBE_BYTES.toLong()).toInt()
            val probeBuffer = ByteArray(probeLen)
            val probeRead = if (probeLen > 0) readFullyUpTo(raf, probeBuffer, probeLen) else 0
            val isBinary =
                FileContentCodec.isLikelyBinary(
                    sample = probeBuffer,
                    sampleLength = probeRead,
                    hasMoreBytesAfterSample = sizeBytes > probeRead.toLong(),
                )
            return if (isBinary) {
                buildBinaryPreview(resolved, sizeBytes, lastModifiedMs, probeBuffer, probeRead)
            } else {
                buildTextSlice(resolved, raf, sizeBytes, lastModifiedMs, offsetBytes, maxBytes)
            }
        }
    }

    internal fun ensureParentInsideSandbox(
        rootCanonical: File,
        parentDir: File,
    ) {
        if (!parentDir.exists() && !parentDir.mkdirs() && !parentDir.isDirectory) {
            throw IOException("Failed to create parent directory '${parentDir.name}'")
        }
        val parentCanonical = parentDir.canonicalFile
        if (!SandboxPathGuard.isInsideRoot(rootCanonical, parentCanonical)) {
            throw IOException("Parent directory escaped sandbox root")
        }
    }

    internal fun writeAtomically(
        parentDir: File,
        target: File,
        bytes: ByteArray,
    ) {
        val tempFile = File.createTempFile(".droidxray-write-", ".tmp", parentDir)
        var committed = false
        try {
            FileOutputStream(tempFile).use { fos ->
                fos.write(bytes)
                fos.flush()
            }
            commitTempFile(tempFile, target)
            committed = true
        } finally {
            if (!committed && tempFile.exists()) {
                tempFile.delete()
            }
        }
    }

    internal fun commitTempFile(
        tempFile: File,
        target: File,
    ) {
        if (tempFile.renameTo(target)) {
            return
        }
        if (target.exists() && !target.delete()) {
            throw IOException("Failed to replace existing file '${target.name}'")
        }
        if (!tempFile.renameTo(target)) {
            throw IOException("Failed to move temporary file to '${target.name}'")
        }
    }

    internal fun readFullyUpTo(
        raf: RandomAccessFile,
        buffer: ByteArray,
        maxLength: Int,
    ): Int {
        var total = 0
        while (total < maxLength) {
            val read = raf.read(buffer, total, maxLength - total)
            if (read == -1) {
                break
            }
            total += read
        }
        return total
    }

    private fun buildBinaryPreview(
        resolved: SandboxPathResult.Allowed,
        sizeBytes: Long,
        lastModifiedMs: Long,
        probeBuffer: ByteArray,
        probeRead: Int,
    ): McpToolResult {
        val previewBytes = probeRead.coerceAtMost(FileContentCodec.HEX_PREVIEW_BYTES)
        val hexContent = FileContentCodec.formatHexPreview(probeBuffer, previewBytes)
        val payload =
            JsonHelpers.obj {
                put("root", resolved.rootName)
                put("relativePath", resolved.normalizedRelativePath)
                put("kind", "file")
                put("sizeBytes", sizeBytes)
                put("lastModifiedMs", lastModifiedMs)
                put("isBinary", true)
                put("encoding", "hex-preview")
                put("offsetBytes", 0L)
                put("returnedBytes", previewBytes)
                put("truncated", sizeBytes > previewBytes.toLong())
                put("nextOffsetBytes", null)
                put("content", hexContent)
            }
        return McpToolResult.success(payload)
    }

    private fun buildTextSlice(
        resolved: SandboxPathResult.Allowed,
        raf: RandomAccessFile,
        sizeBytes: Long,
        lastModifiedMs: Long,
        offsetBytes: Long,
        maxBytes: Int,
    ): McpToolResult {
        if (offsetBytes >= sizeBytes) {
            return textFilePayload(
                resolved,
                TextSlice(sizeBytes, lastModifiedMs, offsetBytes, 0, false, null, ""),
            )
        }
        raf.seek(offsetBytes)
        val remaining = (sizeBytes - offsetBytes).coerceAtMost(maxBytes.toLong()).toInt()
        val sliceBuffer = ByteArray(remaining)
        val rawRead = readFullyUpTo(raf, sliceBuffer, remaining)
        val hasMoreAfterRaw = offsetBytes + rawRead.toLong() < sizeBytes
        val safeLen =
            if (hasMoreAfterRaw) {
                FileContentCodec.trimTrailingIncompleteUtf8(sliceBuffer, rawRead)
            } else {
                rawRead
            }
        val truncated = offsetBytes + safeLen.toLong() < sizeBytes
        val nextOffset = if (truncated) offsetBytes + safeLen.toLong() else null
        val content = String(sliceBuffer, 0, safeLen, Charsets.UTF_8)
        return textFilePayload(
            resolved,
            TextSlice(sizeBytes, lastModifiedMs, offsetBytes, safeLen, truncated, nextOffset, content),
        )
    }

    private fun textFilePayload(
        resolved: SandboxPathResult.Allowed,
        slice: TextSlice,
    ): McpToolResult {
        val payload =
            JsonHelpers.obj {
                put("root", resolved.rootName)
                put("relativePath", resolved.normalizedRelativePath)
                put("kind", "file")
                put("sizeBytes", slice.sizeBytes)
                put("lastModifiedMs", slice.lastModifiedMs)
                put("isBinary", false)
                put("encoding", "utf-8")
                put("offsetBytes", slice.offsetBytes)
                put("returnedBytes", slice.returnedBytes)
                put("truncated", slice.truncated)
                put("nextOffsetBytes", slice.nextOffsetBytes)
                put("content", slice.content)
            }
        return McpToolResult(
            text = payload.toString(),
            isError = false,
            nextCursor = slice.nextOffsetBytes?.toString(),
            cursorFieldName = "nextOffsetBytes",
        )
    }

    private class TextSlice(
        val sizeBytes: Long,
        val lastModifiedMs: Long,
        val offsetBytes: Long,
        val returnedBytes: Int,
        val truncated: Boolean,
        val nextOffsetBytes: Long?,
        val content: String,
    )
}
