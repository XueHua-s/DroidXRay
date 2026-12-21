package io.droidxray.internal.probes.files

import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optIntOrNull
import io.droidxray.internal.util.optLongOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONObject
import java.io.IOException

/**
 * Domain 5 MCP probe module providing sandboxed filesystem tools (docs/06 §2 tools 12–13):
 * - `fs_list_or_read`
 * - `fs_write_or_delete`
 */
internal class FilesProbeModule(
    private val rootsProvider: SandboxRootsProvider,
) {
    internal fun tools(): List<McpTool> =
        listOf(
            McpTool(
                name = TOOL_LIST_OR_READ,
                description =
                    "List directory entries or read a UTF-8 text slice / binary hex header preview from an " +
                        "app-private sandbox directory (files, cache, external_files).",
                inputSchema = buildListOrReadSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args -> executeListOrRead(args) },
            ),
            McpTool(
                name = TOOL_WRITE_OR_DELETE,
                description =
                    "Write a UTF-8 text or Base64 file (up to 512 KB) or delete a file/empty directory inside " +
                        "an app-private sandbox root. Blocks path traversal and managed directories.",
                inputSchema = buildWriteOrDeleteSchema(),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args -> executeWriteOrDelete(args) },
            ),
        )

    internal fun executeListOrRead(arguments: JSONObject): McpToolResult {
        val parsed = parseReadArgs(arguments)
        val argError = parsed.error
        if (argError != null) {
            return argError
        }
        val req = parsed.request!!
        val resolved =
            when (val guard = SandboxPathGuard.resolveForRead(rootsProvider, req.root, req.relativePath)) {
                is SandboxPathResult.Denied -> return McpToolResult.error(guard.errorCode, guard.message)
                is SandboxPathResult.Allowed -> guard
            }

        return SafeCatcher
            .runIsolated { readOrListResolved(resolved, req.offsetBytes, req.maxBytes) }
            .getOrElse { err -> McpToolResult.error(ERR_IO_FAILURE, "Failed to read sandbox path: ${err.message}") }
    }

    internal fun executeWriteOrDelete(arguments: JSONObject): McpToolResult {
        val root = arguments.optStringOrNull("root")
        val relativePath = arguments.optStringOrNull("relativePath")
        val action = arguments.optStringOrNull("action")
        val argError = validateWriteOrDeleteArgs(root, relativePath, action)
        if (argError != null) {
            return argError
        }

        val resolved =
            when (val guard = SandboxPathGuard.resolveForWriteOrDelete(rootsProvider, root!!, relativePath!!)) {
                is SandboxPathResult.Denied -> return McpToolResult.error(guard.errorCode, guard.message)
                is SandboxPathResult.Allowed -> guard
            }

        return SafeCatcher
            .runIsolated {
                when (action!!) {
                    ACTION_WRITE_TEXT -> handleWriteText(resolved, arguments)
                    ACTION_WRITE_BASE64 -> handleWriteBase64(resolved, arguments)
                    ACTION_DELETE -> handleDelete(resolved)
                    else -> McpToolResult.error(ERR_INVALID_ARGUMENT, "Unsupported action '$action'.")
                }
            }.getOrElse { err ->
                McpToolResult.error(ERR_IO_FAILURE, "Failed to execute '$action': ${err.message}")
            }
    }

    private fun parseReadArgs(arguments: JSONObject): ReadParseOutcome {
        val root = arguments.optStringOrNull("root")
        val offsetBytes =
            if (!arguments.has("offsetBytes") || arguments.isNull("offsetBytes")) {
                0L
            } else {
                arguments.optLongOrNull("offsetBytes") ?: -1L
            }
        val rawMax =
            if (!arguments.has("maxBytes") || arguments.isNull("maxBytes")) {
                DEFAULT_READ_MAX_BYTES
            } else {
                arguments.optIntOrNull("maxBytes") ?: -1
            }

        val errorMessage =
            when {
                root.isNullOrBlank() -> "Missing required string parameter 'root'."
                offsetBytes < 0L -> "offsetBytes must be a non-negative integer."
                rawMax <= 0 -> "maxBytes must be a positive integer."
                else -> null
            }
        if (errorMessage != null) {
            return ReadParseOutcome(error = McpToolResult.error(ERR_INVALID_ARGUMENT, errorMessage))
        }
        return ReadParseOutcome(
            request =
                ReadRequest(
                    root = root!!,
                    relativePath = arguments.optStringOrNull("relativePath") ?: "",
                    offsetBytes = offsetBytes,
                    maxBytes = rawMax.coerceAtMost(HARD_READ_MAX_BYTES),
                ),
        )
    }

    private fun readOrListResolved(
        resolved: SandboxPathResult.Allowed,
        offsetBytes: Long,
        maxBytes: Int,
    ): McpToolResult {
        val target = resolved.targetCanonical
        if (!target.exists()) {
            return if (resolved.normalizedRelativePath.isEmpty()) {
                SandboxFileIo.listDirectory(resolved.rootName, "", emptyList())
            } else {
                McpToolResult.error(
                    ERR_FILE_NOT_FOUND,
                    "Path '${resolved.normalizedRelativePath}' does not exist in root '${resolved.rootName}'.",
                )
            }
        }
        return if (target.isDirectory) {
            val children = target.listFiles()?.toList().orEmpty()
            SandboxFileIo.listDirectory(resolved.rootName, resolved.normalizedRelativePath, children)
        } else {
            SandboxFileIo.readFileSlice(resolved, offsetBytes, maxBytes)
        }
    }

    private fun handleWriteText(
        resolved: SandboxPathResult.Allowed,
        arguments: JSONObject,
    ): McpToolResult {
        val content =
            arguments.optStringOrNull("content")
                ?: return McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing required string parameter 'content'.")
        val bytes = content.toByteArray(Charsets.UTF_8)
        if (bytes.size > MAX_SINGLE_WRITE_BYTES) {
            return McpToolResult.error(
                ERR_PAYLOAD_TOO_LARGE,
                "Content size (${bytes.size} bytes) exceeds single-write cap of $MAX_SINGLE_WRITE_BYTES bytes.",
            )
        }
        return writeBytesAndRespond(resolved, ACTION_WRITE_TEXT, bytes)
    }

    private fun handleWriteBase64(
        resolved: SandboxPathResult.Allowed,
        arguments: JSONObject,
    ): McpToolResult {
        val content =
            arguments.optStringOrNull("content")
                ?: return McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing required string parameter 'content'.")
        val bytes =
            when (val decoded = FileContentCodec.decodeBase64(content, MAX_SINGLE_WRITE_BYTES)) {
                is FileContentCodec.Base64DecodeResult.Success -> decoded.bytes
                is FileContentCodec.Base64DecodeResult.TooLarge -> {
                    val msg =
                        "Decoded Base64 size (${decoded.decodedBytes} bytes) exceeds " +
                            "cap of $MAX_SINGLE_WRITE_BYTES bytes."
                    return McpToolResult.error(ERR_PAYLOAD_TOO_LARGE, msg)
                }
                is FileContentCodec.Base64DecodeResult.Invalid ->
                    return McpToolResult.error(ERR_INVALID_ARGUMENT, decoded.message)
            }
        return writeBytesAndRespond(resolved, ACTION_WRITE_BASE64, bytes)
    }

    private fun writeBytesAndRespond(
        resolved: SandboxPathResult.Allowed,
        action: String,
        bytes: ByteArray,
    ): McpToolResult {
        val target = resolved.targetCanonical
        if (target.exists() && target.isDirectory) {
            return McpToolResult.error(
                ERR_IS_DIRECTORY,
                "Cannot overwrite existing directory '${resolved.normalizedRelativePath}'.",
            )
        }
        val parentDir = target.parentFile ?: throw IOException("Target file has no parent directory")
        SandboxFileIo.ensureParentInsideSandbox(resolved.rootCanonical, parentDir)
        SandboxFileIo.writeAtomically(parentDir, target, bytes)
        val payload =
            JsonHelpers.obj {
                put("root", resolved.rootName)
                put("relativePath", resolved.normalizedRelativePath)
                put("action", action)
                put("bytesWritten", bytes.size)
                put("success", true)
            }
        return McpToolResult.success(payload)
    }

    private fun handleDelete(resolved: SandboxPathResult.Allowed): McpToolResult {
        val target = resolved.targetCanonical
        val deleteError =
            when {
                !target.exists() ->
                    McpToolResult.error(
                        ERR_FILE_NOT_FOUND,
                        "Path '${resolved.normalizedRelativePath}' does not exist in root '${resolved.rootName}'.",
                    )
                target.isDirectory && !target.listFiles().isNullOrEmpty() ->
                    McpToolResult.error(
                        ERR_DIRECTORY_NOT_EMPTY,
                        "Refusing to delete non-empty directory '${resolved.normalizedRelativePath}'.",
                    )
                !target.delete() ->
                    McpToolResult.error(ERR_IO_FAILURE, "Unable to delete '${resolved.normalizedRelativePath}'.")
                else -> null
            }
        if (deleteError != null) {
            return deleteError
        }
        val payload =
            JsonHelpers.obj {
                put("root", resolved.rootName)
                put("relativePath", resolved.normalizedRelativePath)
                put("action", ACTION_DELETE)
                put("bytesWritten", 0)
                put("success", true)
            }
        return McpToolResult.success(payload)
    }

    private fun validateWriteOrDeleteArgs(
        root: String?,
        relativePath: String?,
        action: String?,
    ): McpToolResult? {
        val message =
            when {
                root.isNullOrBlank() -> "Missing required string parameter 'root'."
                relativePath.isNullOrBlank() -> "Missing or blank required parameter 'relativePath'."
                action == null || action !in VALID_ACTIONS ->
                    "Invalid action '${action ?: ""}'. Expected one of: WRITE_TEXT, WRITE_BASE64, DELETE."
                else -> null
            }
        return message?.let { McpToolResult.error(ERR_INVALID_ARGUMENT, it) }
    }

    private class ReadRequest(
        val root: String,
        val relativePath: String,
        val offsetBytes: Long,
        val maxBytes: Int,
    )

    private class ReadParseOutcome(
        val request: ReadRequest? = null,
        val error: McpToolResult? = null,
    )

    companion object {
        const val TOOL_LIST_OR_READ: String = "fs_list_or_read"
        const val TOOL_WRITE_OR_DELETE: String = "fs_write_or_delete"

        const val ACTION_WRITE_TEXT: String = "WRITE_TEXT"
        const val ACTION_WRITE_BASE64: String = "WRITE_BASE64"
        const val ACTION_DELETE: String = "DELETE"

        const val DEFAULT_READ_MAX_BYTES: Int = 16_384
        const val HARD_READ_MAX_BYTES: Int = 24_576
        const val MAX_SINGLE_WRITE_BYTES: Int = 512 * 1024

        const val ERR_INVALID_ARGUMENT: String = SandboxPathGuard.ERR_INVALID_ARGUMENT
        const val ERR_FILE_NOT_FOUND: String = "ERR_FILE_NOT_FOUND"
        const val ERR_IS_DIRECTORY: String = "ERR_IS_DIRECTORY"
        const val ERR_DIRECTORY_NOT_EMPTY: String = "ERR_DIRECTORY_NOT_EMPTY"
        const val ERR_PAYLOAD_TOO_LARGE: String = "ERR_PAYLOAD_TOO_LARGE"
        const val ERR_IO_FAILURE: String = "ERR_IO_FAILURE"

        private val VALID_ACTIONS: Set<String> = setOf(ACTION_WRITE_TEXT, ACTION_WRITE_BASE64, ACTION_DELETE)

        internal fun buildListOrReadSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("root") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(SandboxRootsProvider.SUPPORTED_ROOTS))
                    }
                    putObject("relativePath") {
                        put("type", "string")
                        put("default", "")
                    }
                    putObject("offsetBytes") {
                        put("type", "integer")
                        put("minimum", 0)
                        put("default", 0)
                    }
                    putObject("maxBytes") {
                        put("type", "integer")
                        put("minimum", 1)
                        put("maximum", HARD_READ_MAX_BYTES)
                        put("default", DEFAULT_READ_MAX_BYTES)
                    }
                }
                put("required", JsonHelpers.stringArray(listOf("root")))
            }

        internal fun buildWriteOrDeleteSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("root") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(SandboxRootsProvider.SUPPORTED_ROOTS))
                    }
                    putObject("relativePath") {
                        put("type", "string")
                        put("minLength", 1)
                    }
                    putObject("action") {
                        put("type", "string")
                        put(
                            "enum",
                            JsonHelpers.stringArray(listOf(ACTION_WRITE_TEXT, ACTION_WRITE_BASE64, ACTION_DELETE)),
                        )
                    }
                    putObject("content") {
                        put("type", "string")
                    }
                }
                put("required", JsonHelpers.stringArray(listOf("root", "relativePath", "action")))
            }
    }
}
