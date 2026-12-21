package io.droidxray.internal.probes.sqlite

/**
 * Pure Kotlin lexical SQL guard enforcing read-only query isolation (`G-SQL-01`) and
 * full-table mutation protection (`G-SQL-02`) without regex heuristics.
 */
internal object SqlSecurityGuard {
    internal const val ERR_READONLY_VIOLATION: String = "ERR_READONLY_VIOLATION"
    internal const val ERR_MULTI_STATEMENT_FORBIDDEN: String = "ERR_MULTI_STATEMENT_FORBIDDEN"
    internal const val ERR_MUTATION_NOT_ALLOWED: String = "ERR_MUTATION_NOT_ALLOWED"
    internal const val ERR_FULL_TABLE_MUTATION_FORBIDDEN: String = "ERR_FULL_TABLE_MUTATION_FORBIDDEN"

    private val ALLOWED_READONLY_TABLE_PRAGMAS: Set<String> =
        setOf(
            "TABLE_INFO",
            "TABLE_XINFO",
            "INDEX_LIST",
            "INDEX_INFO",
            "FOREIGN_KEY_LIST",
        )

    private const val PRAGMA_USER_VERSION: String = "USER_VERSION"

    internal enum class SqlMutationKind {
        INSERT,
        UPDATE,
        DELETE,
    }

    internal class GuardResult(
        val allowed: Boolean,
        val normalizedSql: String = "",
        val mutationKind: SqlMutationKind? = null,
        val errorCode: String? = null,
        val errorMessage: String? = null,
    ) {
        companion object {
            fun allow(
                normalizedSql: String,
                mutationKind: SqlMutationKind? = null,
            ): GuardResult =
                GuardResult(
                    allowed = true,
                    normalizedSql = normalizedSql,
                    mutationKind = mutationKind,
                )

            fun reject(
                code: String,
                message: String,
            ): GuardResult =
                GuardResult(
                    allowed = false,
                    errorCode = code,
                    errorMessage = message,
                )
        }
    }

    internal fun validateReadOnlyQuery(sql: String): GuardResult {
        val parsed =
            parseSingleStatement(
                sql = sql,
                emptyMessage = "SQL query must not be empty.",
                lexicalErrorCode = ERR_READONLY_VIOLATION,
                multiStmtErrorCode = ERR_READONLY_VIOLATION,
            )
        if (parsed.rejection != null) {
            return parsed.rejection
        }
        val first = parsed.tokens[0]
        val keyword = if (first.type == TokenType.WORD) first.text.uppercase() else ""
        return when (keyword) {
            "SELECT", "EXPLAIN" -> GuardResult.allow(parsed.normalizedSql)
            "PRAGMA" -> validateReadOnlyPragma(parsed.tokens, parsed.normalizedSql)
            else ->
                GuardResult.reject(
                    ERR_READONLY_VIOLATION,
                    "Keyword '${keyword.ifEmpty { first.text }}' is not allowed in read-only db_execute_query.",
                )
        }
    }

    internal fun validateMutation(
        sql: String,
        allowFullTableMutation: Boolean,
    ): GuardResult {
        val parsed =
            parseSingleStatement(
                sql = sql,
                emptyMessage = "SQL mutation must not be empty.",
                lexicalErrorCode = ERR_MUTATION_NOT_ALLOWED,
                multiStmtErrorCode = ERR_MULTI_STATEMENT_FORBIDDEN,
            )
        if (parsed.rejection != null) {
            return parsed.rejection
        }
        val first = parsed.tokens[0]
        val keyword = if (first.type == TokenType.WORD) first.text.uppercase() else ""
        val kind =
            resolveMutationKind(keyword)
                ?: return GuardResult.reject(
                    ERR_MUTATION_NOT_ALLOWED,
                    "Only single-statement INSERT, UPDATE, or DELETE is allowed in db_execute_mutation.",
                )
        val requiresWhere =
            (kind == SqlMutationKind.UPDATE || kind == SqlMutationKind.DELETE) && !allowFullTableMutation
        if (requiresWhere && !hasTopLevelWhere(parsed.tokens)) {
            return GuardResult.reject(
                ERR_FULL_TABLE_MUTATION_FORBIDDEN,
                "$keyword without a top-level WHERE clause is blocked; " +
                    "pass allowFullTableMutation=true to override.",
            )
        }
        return GuardResult.allow(parsed.normalizedSql, kind)
    }

    private fun resolveMutationKind(keyword: String): SqlMutationKind? =
        when (keyword) {
            "INSERT" -> SqlMutationKind.INSERT
            "UPDATE" -> SqlMutationKind.UPDATE
            "DELETE" -> SqlMutationKind.DELETE
            else -> null
        }

    private fun hasTopLevelWhere(tokens: List<Token>): Boolean =
        tokens.any { token ->
            token.type == TokenType.WORD &&
                token.parenDepth == 0 &&
                token.text.equals("WHERE", ignoreCase = true)
        }

    private fun parseSingleStatement(
        sql: String,
        emptyMessage: String,
        lexicalErrorCode: String,
        multiStmtErrorCode: String,
    ): SingleStatementResult {
        val scan = scanSql(sql)
        if (scan.lexicalError != null) {
            return SingleStatementResult(rejection = GuardResult.reject(lexicalErrorCode, scan.lexicalError))
        }
        if (scan.tokens.isEmpty()) {
            return SingleStatementResult(rejection = GuardResult.reject(lexicalErrorCode, emptyMessage))
        }
        val slice = stripSingleTrailingSemicolon(sql, scan.tokens)
        return when {
            slice.hasMultipleStatements ->
                SingleStatementResult(
                    rejection =
                        GuardResult.reject(
                            multiStmtErrorCode,
                            "Multiple SQL statements separated by ';' are forbidden.",
                        ),
                )
            slice.tokens.isEmpty() ->
                SingleStatementResult(rejection = GuardResult.reject(lexicalErrorCode, emptyMessage))
            else -> SingleStatementResult(tokens = slice.tokens, normalizedSql = slice.normalizedSql)
        }
    }

    private fun validateReadOnlyPragma(
        tokens: List<Token>,
        normalizedSql: String,
    ): GuardResult {
        if (tokens.size < 2) {
            return GuardResult.reject(ERR_READONLY_VIOLATION, "Incomplete PRAGMA statement.")
        }
        // Reject any assignment form such as `PRAGMA user_version = 99` or `PRAGMA writable_schema = 1`.
        if (tokens.any { it.type == TokenType.SYMBOL && it.text == "=" }) {
            return GuardResult.reject(
                ERR_READONLY_VIOLATION,
                "PRAGMA assignment ('=') is forbidden in read-only queries.",
            )
        }
        val nameIndex =
            if (tokens.size >= 4 && tokens[2].type == TokenType.SYMBOL && tokens[2].text == ".") {
                3
            } else {
                1
            }
        val nameToken = tokens.getOrNull(nameIndex)
        if (nameToken == null || nameToken.type != TokenType.WORD) {
            return GuardResult.reject(ERR_READONLY_VIOLATION, "Invalid PRAGMA name.")
        }
        val pragmaName = nameToken.text.uppercase()
        if (pragmaName == PRAGMA_USER_VERSION) {
            val hasExtraTokens = tokens.size > nameIndex + 1
            return if (hasExtraTokens) {
                GuardResult.reject(
                    ERR_READONLY_VIOLATION,
                    "PRAGMA user_version with arguments is forbidden in read-only queries.",
                )
            } else {
                GuardResult.allow(normalizedSql)
            }
        }
        if (pragmaName !in ALLOWED_READONLY_TABLE_PRAGMAS) {
            return GuardResult.reject(
                ERR_READONLY_VIOLATION,
                "PRAGMA '$pragmaName' is not in the read-only whitelist.",
            )
        }
        return GuardResult.allow(normalizedSql)
    }

    private fun stripSingleTrailingSemicolon(
        originalSql: String,
        tokens: List<Token>,
    ): StatementSlice {
        val firstSemicolonIdx = tokens.indexOfFirst { it.type == TokenType.SEMICOLON }
        if (firstSemicolonIdx == -1) {
            return StatementSlice(
                tokens = tokens,
                normalizedSql = originalSql.trim(),
                hasMultipleStatements = false,
            )
        }
        if (firstSemicolonIdx != tokens.lastIndex) {
            return StatementSlice(
                tokens = emptyList(),
                normalizedSql = "",
                hasMultipleStatements = true,
            )
        }
        val semiToken = tokens[firstSemicolonIdx]
        val trimmed = originalSql.substring(0, semiToken.startOffset).trim()
        return StatementSlice(
            tokens = tokens.subList(0, firstSemicolonIdx),
            normalizedSql = trimmed,
            hasMultipleStatements = false,
        )
    }

    private enum class TokenType {
        WORD,
        LITERAL,
        SEMICOLON,
        SYMBOL,
    }

    private class Token(
        val type: TokenType,
        val text: String,
        val startOffset: Int,
        val parenDepth: Int,
    )

    private class ScanResult(
        val tokens: List<Token>,
        val lexicalError: String? = null,
    )

    private class StatementSlice(
        val tokens: List<Token>,
        val normalizedSql: String,
        val hasMultipleStatements: Boolean,
    )

    private class SingleStatementResult(
        val tokens: List<Token> = emptyList(),
        val normalizedSql: String = "",
        val rejection: GuardResult? = null,
    )

    private fun scanSql(sql: String): ScanResult = SqlLexicalScanner(sql).scan()

    private class SqlLexicalScanner(
        private val sql: String,
    ) {
        private val tokens = ArrayList<Token>()
        private var index: Int = 0
        private var parenDepth: Int = 0
        private var error: String? = null

        fun scan(): ScanResult {
            while (index < sql.length && error == null) {
                advance()
            }
            return if (error != null) ScanResult(emptyList(), error) else ScanResult(tokens)
        }

        private fun advance() {
            val ch = sql[index]
            when {
                ch.isWhitespace() -> index += 1
                isCommentStart(ch) -> consumeComment(ch)
                isQuoteChar(ch) -> consumeQuotedToken(ch)
                ch == '[' -> consumeBracketToken()
                ch == ';' -> {
                    tokens.add(Token(TokenType.SEMICOLON, ";", index, parenDepth))
                    index += 1
                }
                ch == '(' || ch == ')' -> consumeParen(ch)
                isWordStart(ch) -> consumeWord()
                else -> {
                    tokens.add(Token(TokenType.SYMBOL, ch.toString(), index, parenDepth))
                    index += 1
                }
            }
        }

        private fun isCommentStart(ch: Char): Boolean = (ch == '-' && nextCharIs('-')) || (ch == '/' && nextCharIs('*'))

        private fun consumeComment(ch: Char) {
            if (ch == '-') skipLineComment() else skipBlockComment()
        }

        private fun isQuoteChar(ch: Char): Boolean = ch == '\'' || ch == '"' || ch == '`'

        private fun isWordStart(ch: Char): Boolean = ch == '_' || ch.isLetter()

        private fun nextCharIs(expected: Char): Boolean = index + 1 < sql.length && sql[index + 1] == expected

        private fun skipLineComment() {
            val newline = sql.indexOf('\n', startIndex = index + 2)
            index = if (newline < 0) sql.length else newline + 1
        }

        private fun skipBlockComment() {
            val close = sql.indexOf("*/", startIndex = index + 2)
            if (close < 0) {
                error = "Unterminated block comment '/*'."
            } else {
                index = close + 2
            }
        }

        private fun consumeQuotedToken(quote: Char) {
            val start = index
            var pos = start + 1
            while (pos < sql.length) {
                if (sql[pos] == quote) {
                    if (pos + 1 < sql.length && sql[pos + 1] == quote) {
                        pos += 2
                    } else {
                        tokens.add(Token(TokenType.LITERAL, sql.substring(start, pos + 1), start, parenDepth))
                        index = pos + 1
                        return
                    }
                } else {
                    pos++
                }
            }
            error = "Unterminated quoted literal ($quote)."
        }

        private fun consumeBracketToken() {
            val start = index
            val end = sql.indexOf(']', startIndex = start + 1)
            if (end < 0) {
                error = "Unterminated bracket identifier '['."
            } else {
                tokens.add(Token(TokenType.LITERAL, sql.substring(start, end + 1), start, parenDepth))
                index = end + 1
            }
        }

        private fun consumeParen(ch: Char) {
            if (ch == '(') {
                tokens.add(Token(TokenType.SYMBOL, "(", index, parenDepth))
                parenDepth += 1
            } else {
                parenDepth = (parenDepth - 1).coerceAtLeast(0)
                tokens.add(Token(TokenType.SYMBOL, ")", index, parenDepth))
            }
            index += 1
        }

        private fun consumeWord() {
            val start = index
            var pos = start + 1
            while (pos < sql.length) {
                val ch = sql[pos]
                if (ch == '_' || ch == '$' || ch.isLetterOrDigit()) {
                    pos++
                } else {
                    break
                }
            }
            tokens.add(Token(TokenType.WORD, sql.substring(start, pos), start, parenDepth))
            index = pos
        }
    }
}
