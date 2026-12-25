// Self-contained browser-executable MCP tool schema catalog (15 built-in + 2 custom tools).

export function createDemoToolDescriptors() {
  const tool = (name, description, properties, required) => ({
    name,
    description,
    inputSchema: { type: "object", ...(required ? { required } : {}), properties },
  });
  const s = (extra) => ({ type: "string", ...extra });
  const n = (d) => ({ type: "integer", default: d });
  const b = (d) => ({ type: "boolean", default: d });

  return [
    tool(
      "app_get_overview",
      "Inspect host app package, PID, foreground Activity, heap usage, crash state, discovered SQLite/KV stores, and probe status.",
      {},
    ),
    tool(
      "logs_query_recent",
      "Query single-PID isolated Logcat entries and persisted last uncaught crash snapshot.",
      {
        minLevel: s({ enum: ["V", "D", "I", "W", "E"], default: "W" }),
        tagContains: s(),
        messageContains: s(),
        includeLastCrash: b(true),
        limit: n(80),
      },
    ),
    tool(
      "network_list_recent",
      "List recent OkHttp request summaries in reverse chronological order.",
      {
        urlContains: s(),
        method: s({ enum: ["GET", "POST", "PUT", "DELETE", "PATCH"] }),
        statusCode: { type: "integer" },
        onlyErrors: b(false),
        limit: n(20),
      },
    ),
    tool(
      "network_get_detail",
      "Read redacted headers, request body, and paginated response body for a requestId.",
      { requestId: s({ default: "req_007" }), bodyOffset: n(0), maxBodyLength: n(20480) },
      ["requestId"],
    ),
    tool(
      "network_upsert_mock_rule",
      "Inject or update a live runtime OkHttp mock rule with custom status, headers, delay, and body.",
      {
        ruleId: s(),
        method: s({ default: "GET" }),
        urlPattern: s({ default: "/api/v1/profile" }),
        statusCode: n(200),
        responseHeaders: { type: "object", default: { "Content-Type": "application/json" } },
        responseBody: s({ default: '{"ok":true,"mockedBy":"DroidXRay"}' }),
        delayMs: n(0),
        times: n(-1),
      },
      ["urlPattern", "responseBody"],
    ),
    tool("network_remove_mock_rules", "List active HTTP mock rules or delete one/all rules.", {
      ruleId: s(),
      clearAll: b(false),
    }),
    tool(
      "db_inspect_schema",
      "Discover SQLite/Room/SQLCipher databases or inspect full table DDL for a dbName.",
      { dbName: s({ default: "shop_room.db" }) },
    ),
    tool(
      "db_execute_query",
      "Execute a guarded read-only SELECT / PRAGMA / EXPLAIN query on a database.",
      {
        dbName: s({ default: "shop_room.db" }),
        sql: s({ default: 'SELECT * FROM "checkout_orders"' }),
        bindArgs: { type: "array" },
        limit: n(50),
        offset: n(0),
      },
      ["dbName", "sql"],
    ),
    tool(
      "db_execute_mutation",
      "Execute a parameterized INSERT, UPDATE, or DELETE inside a transaction.",
      {
        dbName: s({ default: "shop_room.db" }),
        sql: s({
          default:
            'UPDATE "checkout_orders" SET "discount_cents" = 1500, "sync_state" = \'SYNCED\' WHERE "order_id" = \'ORD-2025-8841\'',
        }),
        bindArgs: { type: "array" },
        allowFullTableMutation: b(false),
      },
      ["dbName", "sql"],
    ),
    tool(
      "kv_list_stores_and_keys",
      "List SharedPreferences, DataStore, and MMKV stores or paginate entries in a store.",
      {
        engine: s({ enum: ["SP", "DATASTORE", "MMKV"] }),
        storeName: s(),
        keyContains: s(),
        limit: n(100),
        offset: n(0),
      },
    ),
    tool(
      "kv_mutate_entry",
      "Set, remove, or clear keys in SharedPreferences, DataStore, or MMKV.",
      {
        engine: s({ enum: ["SP", "DATASTORE", "MMKV"], default: "MMKV" }),
        storeName: s({ default: "mmkv.default" }),
        action: s({ enum: ["SET", "REMOVE", "CLEAR_STORE"], default: "SET" }),
        key: s({ default: "refresh_token" }),
        valueType: s({ default: "STRING" }),
        value: s({ default: "rt_live_9941_restored" }),
      },
      ["engine", "storeName", "action"],
    ),
    tool(
      "fs_list_or_read",
      "Browse app sandbox directories (files, cache, external_files) or read files.",
      {
        root: s({ enum: ["files", "cache", "external_files"], default: "files" }),
        relativePath: s({ default: "" }),
        offsetBytes: n(0),
        maxBytes: n(16384),
      },
      ["root"],
    ),
    tool(
      "fs_write_or_delete",
      "Write UTF-8/Base64 test configs or delete sandbox files safely.",
      {
        root: s({ enum: ["files", "cache", "external_files"], default: "files" }),
        relativePath: s({ default: "config/feature_flags.json" }),
        action: s({ enum: ["WRITE_TEXT", "WRITE_BASE64", "DELETE"], default: "WRITE_TEXT" }),
        content: s({ default: '{"promoBanner":true}' }),
      },
      ["root", "relativePath", "action"],
    ),
    tool(
      "ui_dump_hierarchy",
      "Capture foreground Activity merged Android View, Jetpack Compose, and Flutter semantics tree.",
      { maxDepth: n(18), onlyVisible: b(true), includeComposeUnmerged: b(false) },
    ),
    tool(
      "ui_perform_action",
      "Execute in-process UI gestures, text input, or key events across View, Compose, and Flutter without adb.",
      {
        action: s({
          enum: ["tap", "long_press", "swipe", "input_text", "key_event"],
          default: "tap",
        }),
        nodeId: s({ default: "compose_btn_pay_now" }),
        x: { type: "integer" },
        y: { type: "integer" },
        endX: { type: "integer" },
        endY: { type: "integer" },
        direction: s({ enum: ["up", "down", "left", "right"] }),
        durationMs: { type: "integer" },
        text: s(),
        key: s({
          enum: [
            "back",
            "enter",
            "delete",
            "backspace",
            "tab",
            "escape",
            "dpad_up",
            "dpad_down",
            "dpad_left",
            "dpad_right",
          ],
        }),
      },
      ["action"],
    ),
    tool(
      "app_switch_env",
      "Host custom tool: switch Acme Shop backend API environment without restarting.",
      {
        env: s({ enum: ["staging", "prod-canary", "mock-local"], default: "staging" }),
        clearHttpCache: b(true),
      },
      ["env"],
    ),
    tool(
      "auth_seed_expired_token",
      "Host custom tool: clear refresh_token in mmkv.default and trigger a fresh 401 probe.",
      { clearRefreshToken: b(true), triggerProfileRequest: b(true) },
    ),
  ];
}
