package io.droidxray.internal.mcp

import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import org.json.JSONObject

/**
 * MCP semantic tool annotations serialized into `tools/list` responses.
 */
internal data class McpToolAnnotations(
    val readOnlyHint: Boolean? = null,
    val destructiveHint: Boolean? = null,
    val idempotentHint: Boolean? = null,
    val openWorldHint: Boolean? = null,
) {
    internal fun toJsonOrNull(): JSONObject? {
        val allNull =
            listOf(readOnlyHint, destructiveHint, idempotentHint, openWorldHint).all { it == null }
        if (allNull) {
            return null
        }
        return JsonHelpers.obj {
            putIfNotNull("readOnlyHint", readOnlyHint)
            putIfNotNull("destructiveHint", destructiveHint)
            putIfNotNull("idempotentHint", idempotentHint)
            putIfNotNull("openWorldHint", openWorldHint)
        }
    }

    internal companion object {
        val READ_ONLY: McpToolAnnotations =
            McpToolAnnotations(
                readOnlyHint = true,
                destructiveHint = false,
                idempotentHint = true,
                openWorldHint = false,
            )

        val MUTATING: McpToolAnnotations =
            McpToolAnnotations(
                readOnlyHint = false,
                destructiveHint = true,
                idempotentHint = false,
                openWorldHint = false,
            )
    }
}

/**
 * Result returned by an [McpToolHandler]. The MCP engine passes [text] through `McpOutputGuard`
 * to enforce the configured UTF-8 response size budget before wrapping into `CallToolResult`.
 */
internal data class McpToolResult(
    val text: String,
    val isError: Boolean = false,
    val nextCursor: String? = null,
    val cursorFieldName: String = DEFAULT_CURSOR_FIELD,
) {
    internal companion object {
        const val DEFAULT_CURSOR_FIELD: String = "nextCursor"

        internal fun success(json: JSONObject): McpToolResult = McpToolResult(text = json.toString(), isError = false)

        internal fun success(text: String): McpToolResult = McpToolResult(text = text, isError = false)

        internal fun error(
            code: String,
            message: String,
            detail: String? = null,
        ): McpToolResult {
            val body =
                JsonHelpers.obj {
                    put("errorCode", code)
                    put("message", message)
                    putIfNotNull("detail", detail)
                }
            return McpToolResult(text = body.toString(), isError = true)
        }

        internal fun error(message: String): McpToolResult = McpToolResult(text = message, isError = true)
    }
}

internal fun interface McpToolHandler {
    fun execute(arguments: JSONObject): McpToolResult
}

/**
 * Executable MCP tool contract registered with [McpToolRegistry].
 */
internal data class McpTool(
    val name: String,
    val description: String,
    val inputSchema: JSONObject,
    val annotations: McpToolAnnotations = McpToolAnnotations(),
    val handler: McpToolHandler,
) {
    init {
        require(isValidName(name)) {
            "Invalid MCP tool name '$name': must match ${NAME_REGEX.pattern}"
        }
        require(description.isNotBlank()) {
            "MCP tool '$name' description must not be blank"
        }
    }

    internal fun toListEntryJson(): JSONObject =
        JsonHelpers.obj {
            put("name", name)
            put("description", description)
            put("inputSchema", inputSchema)
            putIfNotNull("annotations", annotations.toJsonOrNull())
        }

    internal companion object {
        val NAME_REGEX: Regex = Regex("^[a-z][a-z0-9_]{2,48}$")

        internal fun isValidName(name: String): Boolean = NAME_REGEX.matches(name)

        internal fun emptyObjectSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {}
                put("additionalProperties", false)
            }

        internal fun fromSchemaJson(
            name: String,
            description: String,
            inputSchemaJson: String,
            annotations: McpToolAnnotations = McpToolAnnotations(),
            handler: McpToolHandler,
        ): McpTool {
            val schema =
                JsonHelpers.parseObject(inputSchemaJson).getOrElse { err ->
                    throw IllegalArgumentException(
                        "Invalid inputSchema JSON for tool '$name': ${err.message}",
                        err,
                    )
                }
            return McpTool(
                name = name,
                description = description,
                inputSchema = schema,
                annotations = annotations,
                handler = handler,
            )
        }

        /**
         * Wraps a host-supplied suspending custom tool callback with [SafeCatcher.runSuspendIsolated]
         * and standard `ERR_CUSTOM_TOOL_FAILED` error-envelope mapping.
         */
        internal fun fromCustomSuspendHandler(
            name: String,
            description: String,
            inputSchemaJson: String,
            handler: suspend (argumentsJson: String) -> String,
        ): McpTool =
            fromSchemaJson(
                name = name,
                description = description,
                inputSchemaJson = inputSchemaJson,
                handler = { arguments ->
                    val outcome = SafeCatcher.runSuspendIsolated { handler(arguments.toString()) }
                    outcome.fold(
                        onSuccess = { output -> McpToolResult.success(output) },
                        onFailure = { err ->
                            McpToolResult.error(
                                code = "ERR_CUSTOM_TOOL_FAILED",
                                message = "Custom tool '$name' failed",
                                detail = err.message ?: err.javaClass.simpleName,
                            )
                        },
                    )
                },
            )
    }
}
