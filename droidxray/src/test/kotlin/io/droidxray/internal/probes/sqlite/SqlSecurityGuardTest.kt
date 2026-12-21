package io.droidxray.internal.probes.sqlite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SqlSecurityGuardTest {
    @Test
    fun goldenSql01_blocksSemicolonBypassInReadOnlyQuery() {
        val result = SqlSecurityGuard.validateReadOnlyQuery("SELECT 1; DELETE FROM users")
        assertFalse(result.allowed)
        assertEquals(SqlSecurityGuard.ERR_READONLY_VIOLATION, result.errorCode)
    }

    @Test
    fun goldenSql01_blocksBlockCommentUpdateBypassInReadOnlyQuery() {
        val result = SqlSecurityGuard.validateReadOnlyQuery("/*comment*/ UPDATE users SET a=1")
        assertFalse(result.allowed)
        assertEquals(SqlSecurityGuard.ERR_READONLY_VIOLATION, result.errorCode)
    }

    @Test
    fun goldenSql01_blocksDangerousPragmaInReadOnlyQuery() {
        val result = SqlSecurityGuard.validateReadOnlyQuery("PRAGMA writable_schema=1")
        assertFalse(result.allowed)
        assertEquals(SqlSecurityGuard.ERR_READONLY_VIOLATION, result.errorCode)
    }

    @Test
    fun readOnlyGuard_allowsSafeSelectExplainAndWhitelistedPragmas() {
        val validQueries =
            listOf(
                "SELECT * FROM users WHERE id = 1",
                "/* lead */ SELECT 'a; DELETE FROM users' AS txt",
                "-- line comment\nSELECT 'it''s; fine' FROM [weird;table]",
                "SELECT \"col;1\" FROM `my;tbl` /* ; DROP TABLE x */",
                "SELECT 1; ",
                "SELECT 1; -- trailing comment",
                "EXPLAIN SELECT * FROM users",
                "EXPLAIN QUERY PLAN SELECT * FROM users WHERE id = ?",
                "PRAGMA table_info(users)",
                "PRAGMA main.table_info('users')",
                "PRAGMA table_xinfo(users)",
                "PRAGMA index_list(users)",
                "PRAGMA index_info(idx_users_email)",
                "PRAGMA foreign_key_list(orders)",
                "PRAGMA user_version",
                "PRAGMA main.user_version",
            )
        for (sql in validQueries) {
            val result = SqlSecurityGuard.validateReadOnlyQuery(sql)
            assertTrue("Expected allowed for: $sql (error=${result.errorMessage})", result.allowed)
        }

        val trailing = SqlSecurityGuard.validateReadOnlyQuery("  SELECT 1;  -- comment")
        assertTrue(trailing.allowed)
        assertEquals("SELECT 1", trailing.normalizedSql)
    }

    @Test
    fun readOnlyGuard_rejectsTrickyBypassAndMalformedInputs() {
        val blockedQueries =
            listOf(
                "",
                "   -- only comment",
                "/* unclosed comment SELECT 1",
                "SELECT 'unterminated string",
                "SELECT \"unterminated ident",
                "SELECT `unterminated backtick",
                "SELECT [unterminated bracket",
                "SELECT 'it'''; DELETE FROM users",
                "SELECT 1;;",
                "SELECT 1; SELECT 2",
                "-- comment\nDELETE FROM users",
                "INSERT INTO users(name) VALUES ('x')",
                "DROP TABLE users",
                "ATTACH DATABASE ':memory:' AS aux",
                "PRAGMA user_version = 99",
                "PRAGMA user_version(99)",
                "PRAGMA journal_mode = WAL",
                "PRAGMA foreign_keys = ON",
                "PRAGMA table_info(users) = 1",
                "PRAGMA",
            )
        for (sql in blockedQueries) {
            val result = SqlSecurityGuard.validateReadOnlyQuery(sql)
            assertFalse("Expected blocked for: $sql", result.allowed)
            assertEquals(
                "Expected ERR_READONLY_VIOLATION for: $sql",
                SqlSecurityGuard.ERR_READONLY_VIOLATION,
                result.errorCode,
            )
        }
    }

    @Test
    fun goldenSql02_blocksFullTableDeleteAndUpdateWithoutWhere() {
        val deleteResult =
            SqlSecurityGuard.validateMutation(
                sql = "DELETE FROM cart_items",
                allowFullTableMutation = false,
            )
        assertFalse(deleteResult.allowed)
        assertEquals(SqlSecurityGuard.ERR_FULL_TABLE_MUTATION_FORBIDDEN, deleteResult.errorCode)

        val updateResult =
            SqlSecurityGuard.validateMutation(
                sql = "UPDATE users SET active = 0",
                allowFullTableMutation = false,
            )
        assertFalse(updateResult.allowed)
        assertEquals(SqlSecurityGuard.ERR_FULL_TABLE_MUTATION_FORBIDDEN, updateResult.errorCode)
    }

    @Test
    fun mutationGuard_rejectsFakeWhereInsideCommentsStringsOrSubqueries() {
        val fakeWhereMutations =
            listOf(
                "DELETE FROM cart_items /* WHERE id = 1 */",
                "DELETE FROM cart_items -- WHERE id = 1",
                "UPDATE users SET note = 'WHERE id = 1'",
                "UPDATE users SET score = (SELECT score FROM other WHERE id = 1)",
            )
        for (sql in fakeWhereMutations) {
            val result = SqlSecurityGuard.validateMutation(sql, allowFullTableMutation = false)
            assertFalse("Expected blocked for fake WHERE: $sql", result.allowed)
            assertEquals(SqlSecurityGuard.ERR_FULL_TABLE_MUTATION_FORBIDDEN, result.errorCode)
        }
    }

    @Test
    fun mutationGuard_allowsWhereOrExplicitOverrideAndInsert() {
        val deleteWithWhere =
            SqlSecurityGuard.validateMutation(
                sql = "DELETE FROM cart_items WHERE id = ?;",
                allowFullTableMutation = false,
            )
        assertTrue(deleteWithWhere.allowed)
        assertEquals(SqlSecurityGuard.SqlMutationKind.DELETE, deleteWithWhere.mutationKind)
        assertEquals("DELETE FROM cart_items WHERE id = ?", deleteWithWhere.normalizedSql)

        val deleteOverride =
            SqlSecurityGuard.validateMutation(
                sql = "DELETE FROM cart_items",
                allowFullTableMutation = true,
            )
        assertTrue(deleteOverride.allowed)
        assertEquals(SqlSecurityGuard.SqlMutationKind.DELETE, deleteOverride.mutationKind)

        val updateWithWhere =
            SqlSecurityGuard.validateMutation(
                sql = "/* tag */ UPDATE users SET name = ? WHERE id = ?",
                allowFullTableMutation = false,
            )
        assertTrue(updateWithWhere.allowed)
        assertEquals(SqlSecurityGuard.SqlMutationKind.UPDATE, updateWithWhere.mutationKind)

        val insert =
            SqlSecurityGuard.validateMutation(
                sql = "INSERT INTO users (name) VALUES (?)",
                allowFullTableMutation = false,
            )
        assertTrue(insert.allowed)
        assertEquals(SqlSecurityGuard.SqlMutationKind.INSERT, insert.mutationKind)
    }

    @Test
    fun mutationGuard_rejectsDdlAndMultiStatement() {
        val ddlStatements =
            listOf(
                "DROP TABLE users",
                "ALTER TABLE users ADD COLUMN age INT",
                "CREATE TABLE evil (id INT)",
                "ATTACH DATABASE 'x.db' AS x",
                "PRAGMA user_version = 10",
                "SELECT * FROM users",
                "",
            )
        for (sql in ddlStatements) {
            val result = SqlSecurityGuard.validateMutation(sql, allowFullTableMutation = true)
            assertFalse("Expected blocked DDL/non-DML: $sql", result.allowed)
            assertEquals(SqlSecurityGuard.ERR_MUTATION_NOT_ALLOWED, result.errorCode)
        }

        val multi =
            SqlSecurityGuard.validateMutation(
                sql = "DELETE FROM users WHERE id = 1; DROP TABLE users",
                allowFullTableMutation = true,
            )
        assertFalse(multi.allowed)
        assertEquals(SqlSecurityGuard.ERR_MULTI_STATEMENT_FORBIDDEN, multi.errorCode)
    }
}
