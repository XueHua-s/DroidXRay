// Self-contained browser-executable mutable scenario fixtures serialized into /demo/index.html.

export function createInitialDemoState() {
  const now = Date.now();
  const mkLog = (pid, [timestamp, tid, level, tag, message]) => ({
    timestamp,
    pid,
    tid,
    level,
    tag,
    message,
  });
  const mkCol = (cid, name, type, notNull = true, defaultValue = null, primaryKeyOrder = 0) => ({
    cid,
    name,
    type,
    notNull,
    defaultValue,
    primaryKeyOrder,
  });
  const mkTbl = (name, type, sql, columns, rows, indexes = []) => ({
    name,
    type,
    sql,
    columns,
    indexes,
    rows,
  });
  const mkKv = (rows) => rows.map(([key, valueType, value]) => ({ key, valueType, value }));
  const mkMmkv = (rows) =>
    rows.map(([key, valueType, value, rawByteLength, candidates]) => ({
      key,
      valueType,
      value,
      typeHint: "raw_mmkv",
      rawByteLength,
      candidates,
    }));
  const mkFile = (ageMs, content, extra) => ({
    isBinary: false,
    lastModifiedMs: now - ageMs,
    content: typeof content === "string" ? content : JSON.stringify(content, null, 2),
    ...extra,
  });
  const mkNet = (id, ageMs, method, url, statusCode, durationMs, reqBody, resObj, extra) => {
    const responseBody = JSON.stringify(resObj, null, 2);
    const requestBody = reqBody ? JSON.stringify(reqBody, null, 2) : null;
    return {
      requestId: id,
      timestampMs: now - ageMs,
      method,
      url,
      statusCode,
      durationMs,
      requestBytes: requestBody ? requestBody.length : 0,
      responseBytes: responseBody.length,
      contentType: "application/json; charset=utf-8",
      mocked: false,
      mockRuleId: null,
      error: null,
      bodySkippedReason: null,
      requestHeaders: {
        Authorization: "Bearer ***REDACTED***",
        "X-App-Version": "2.14.0-debug",
        Accept: "application/json",
      },
      requestBody,
      responseHeaders: { "Content-Type": "application/json; charset=utf-8" },
      responseBody,
      ...extra,
    };
  };

  const preCrashLogs = [
    ["10:14:01.410", 18109, "I", "AcmeApp", "Process 18109 resumed CheckoutComposeActivity"],
    ["10:14:01.522", 18109, "D", "CartStore", "Loaded 2 cart items from shop_room.db (2ms)"],
    ["10:14:01.608", 18151, "D", "RoomSyncWorker", "Inspecting pending row ORD-2025-8841"],
    ["10:14:01.715", 18151, "W", "RoomSyncWorker", "ORD-2025-8841 discount_cents=-9900 LOCKED"],
    ["10:14:01.890", 18109, "I", "LoginViewModel", "User tapped login_submit_btn (alex@acme)"],
    ["10:14:01.944", 18144, "D", "OkHttp", "--> GET https://api.acme-shop.dev/api/v1/profile"],
    ["10:14:02.062", 18144, "W", "OkHttp", "<-- 401 Unauthorized /api/v1/profile (118ms)"],
    ["10:14:02.066", 18144, "D", "TokenRefresh", "401 TOKEN_EXPIRED; querying mmkv.default"],
    ["10:14:02.070", 18144, "W", "MMKVBridge", "mmkv.default['refresh_token'] length=0 bytes"],
    ["10:14:02.081", 18144, "I", "AuthRepository", "Fallback POST /api/v1/auth/login (retry=1)"],
    ["10:14:02.393", 18144, "E", "OkHttp", "<-- 503 Service Unavailable /api/v1/auth/login"],
    ["10:14:02.410", 18109, "W", "CheckoutVM", "Displaying token_error_banner on checkout"],
    ["10:14:02.455", 18109, "D", "ComposeUI", "Recomposed token_error_banner + btn_pay_now"],
    ["10:14:02.512", 18144, "D", "RetryPolicy", "Backoff 1200ms elapsed; scheduling retry #2"],
    ["10:14:02.560", 18144, "I", "TokenRefresh", "Re-reading refresh_token from mmkv.default"],
    ["10:14:02.563", 18144, "W", "MMKVBridge", "refresh_token still empty after fallback login"],
    ["10:14:02.580", 18144, "E", "TokenRefresh", "Precondition failed: refreshToken.isNotBlank()"],
    ["10:14:02.592", 18144, "E", "OkHttp", "Unhandled exception in OkHttp Dispatcher"],
    ["10:14:02.601", 18144, "E", "DroidXRayCrash", "Persisting crash snapshot + 2 failed requests"],
    [
      "10:14:02.609",
      18144,
      "E",
      "AndroidRuntime",
      "FATAL EXCEPTION: IllegalStateException: TokenRefreshInterceptor: empty refresh_token on retry",
    ],
  ].map((row) => mkLog(18109, row));

  const logs = [
    ["10:18:10.012", 18422, "I", "DroidXRay", "MCP & Web Inspector on 127.0.0.1:18080 (1.8ms)"],
    ["10:18:10.044", 18422, "I", "DroidXRayCrash", "Hydrated crash snapshot (PID 18109)"],
    ["10:18:11.120", 18422, "D", "CheckoutCompose", "Mounted ComposeView (1080x2400) testTags"],
    ["10:18:12.018", 18441, "I", "OkHttp", "200 GET /api/v1/config/flags (48ms)"],
    ["10:18:12.405", 18441, "I", "OkHttp", "200 GET /api/v1/cart/items (64ms, 2 items)"],
    ["10:18:14.210", 18442, "W", "RoomSyncWorker", "Dirty row ORD-2025-8841 discount_cents=-9900"],
    ["10:18:14.378", 18441, "E", "CheckoutApi", "422 POST /api/v1/checkout/quote OUT_OF_RANGE"],
    ["10:18:16.902", 18441, "W", "MMKVBridge", "mmkv.default['refresh_token'] is empty (0 B)"],
    ["10:18:17.245", 18441, "E", "TokenRefresh", "401 GET /api/v1/profile (TOKEN_EXPIRED)"],
    ["10:18:18.010", 18422, "V", "UiTreeProbe", "PixelCopy + Compose semantics ready (4ms)"],
  ].map((row) => mkLog(18422, row));

  const stackTrace = [
    "java.lang.IllegalStateException: TokenRefreshInterceptor: empty refresh_token on retry",
    "    at com.acme.shop.net.TokenRefreshInterceptor.intercept(TokenRefreshInterceptor.kt:84)",
    "    at okhttp3.internal.http.RealInterceptorChain.proceed(RealInterceptorChain.kt:109)",
    "    at io.droidxray.internal.probe.network.DroidXRayInterceptor.intercept(DroidXRayInterceptor.kt:61)",
    "    at okhttp3.internal.http.RealInterceptorChain.proceed(RealInterceptorChain.kt:109)",
    "    at okhttp3.internal.connection.RealCall.getResponseWithInterceptorChain$okhttp(RealCall.kt:201)",
    "    at okhttp3.internal.connection.RealCall$AsyncCall.run(RealCall.kt:517)",
    "    at java.util.concurrent.ThreadPoolExecutor.runWorker(ThreadPoolExecutor.java:1145)",
    "    at java.lang.Thread.run(Thread.java:1012)",
  ].join("\n");

  const api = "https://api.acme-shop.dev/api/v1";
  const networkRecords = [
    mkNet("req_007", 3200, "GET", `${api}/profile`, 401, 142, null, {
      error: "TOKEN_EXPIRED",
      code: 40102,
      message: "Access token expired; refresh_token in mmkv.default is empty.",
      traceId: "tr_98a4f21c",
    }),
    mkNet(
      "req_006",
      4100,
      "POST",
      `${api}/auth/refresh`,
      401,
      89,
      { refreshToken: "", deviceId: "px9p-8841" },
      { error: "INVALID_REFRESH_TOKEN", message: "refresh_token must not be blank" },
    ),
    mkNet(
      "req_005",
      6500,
      "POST",
      `${api}/checkout/quote`,
      422,
      168,
      { orderId: "ORD-2025-8841", discountCents: -9900, syncState: "PENDING_LOCK" },
      {
        error: "DISCOUNT_OUT_OF_RANGE",
        field: "discount_cents",
        message: "Negative discount_cents (-9900) rejected; repair Room cache row.",
      },
    ),
    mkNet("req_004", 11400, "GET", `${api}/cart/items`, 200, 64, null, {
      items: [
        { sku: "SKU-BUDS-P2", title: "Pixel Buds Pro 2", qty: 1, unitPriceCents: 19900 },
        { sku: "SKU-GAN-65W", title: "USB-C GaN 65W Charger", qty: 1, unitPriceCents: 5000 },
      ],
      subtotalCents: 24900,
    }),
    mkNet("req_003", 15900, "GET", `${api}/config/flags`, 200, 48, null, {
      composeCheckoutV2: true,
      promoBanner: true,
      apiEnv: "staging",
    }),
    mkNet(
      "req_002",
      245000,
      "POST",
      `${api}/auth/login`,
      503,
      312,
      { email: "alex@acme-shop.dev", password: "***REDACTED***" },
      { error: "UPSTREAM_TIMEOUT", message: "Auth gateway timeout before retry crash" },
      { fromPreviousProcess: true, previousPid: 18109 },
    ),
    mkNet(
      "req_001",
      246000,
      "GET",
      `${api}/profile`,
      401,
      118,
      null,
      { error: "TOKEN_EXPIRED", code: 40102 },
      { fromPreviousProcess: true, previousPid: 18109 },
    ),
  ];

  const mockRules = [
    {
      ruleId: "mock_profile_200",
      method: "GET",
      urlPattern: "/api/v1/profile",
      statusCode: 200,
      responseHeaders: { "Content-Type": "application/json", "X-DroidXRay-Mock": "true" },
      responseBody: JSON.stringify(
        {
          userId: "usr_42",
          email: "alex@acme-shop.dev",
          tier: "PRO",
          tokenValid: true,
          mockedBy: "DroidXRay",
        },
        null,
        2,
      ),
      delayMs: 35,
      times: -1,
      remainingTimes: -1,
      hitCount: 0,
      createdAtMs: now - 60_000,
    },
  ];

  const databases = {
    "shop_room.db": {
      info: { name: "shop_room.db", source: "discovered", writable: true, sizeBytes: 147456 },
      version: 7,
      tables: {
        checkout_orders: mkTbl(
          "checkout_orders",
          "table",
          'CREATE TABLE "checkout_orders" ("order_id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL, "subtotal_cents" INTEGER NOT NULL, "discount_cents" INTEGER NOT NULL, "sync_state" TEXT NOT NULL, "updated_at" INTEGER NOT NULL)',
          [
            mkCol(0, "order_id", "TEXT", true, null, 1),
            mkCol(1, "user_id", "TEXT"),
            mkCol(2, "subtotal_cents", "INTEGER", true, "0"),
            mkCol(3, "discount_cents", "INTEGER", true, "0"),
            mkCol(4, "sync_state", "TEXT", true, "'SYNCED'"),
            mkCol(5, "updated_at", "INTEGER"),
          ],
          [
            ["ORD-2025-8841", "usr_42", 24900, -9900, "PENDING_LOCK", 1745601420000],
            ["ORD-2025-8840", "usr_42", 18900, 1500, "SYNCED", 1745598100000],
            ["ORD-2025-8839", "usr_42", 6400, 0, "SYNCED", 1745512200000],
            ["ORD-2025-8838", "usr_19", 42900, 3000, "SYNCED", 1745480000000],
          ],
          [
            {
              name: "idx_checkout_sync_state",
              unique: false,
              sql: "CREATE INDEX idx_checkout_sync_state ON checkout_orders(sync_state)",
            },
          ],
        ),
        cart_items: mkTbl(
          "cart_items",
          "table",
          'CREATE TABLE "cart_items" ("sku" TEXT PRIMARY KEY NOT NULL, "title" TEXT NOT NULL, "qty" INTEGER NOT NULL, "unit_price_cents" INTEGER NOT NULL, "in_stock" INTEGER NOT NULL)',
          [
            mkCol(0, "sku", "TEXT", true, null, 1),
            mkCol(1, "title", "TEXT"),
            mkCol(2, "qty", "INTEGER", true, "1"),
            mkCol(3, "unit_price_cents", "INTEGER"),
            mkCol(4, "in_stock", "INTEGER", true, "1"),
          ],
          [
            ["SKU-BUDS-P2", "Pixel Buds Pro 2", 1, 19900, 1],
            ["SKU-GAN-65W", "USB-C GaN 65W Charger", 1, 5000, 1],
          ],
        ),
        room_master_table: mkTbl(
          "room_master_table",
          "table",
          'CREATE TABLE "room_master_table" ("id" INTEGER PRIMARY KEY, "identity_hash" TEXT)',
          [mkCol(0, "id", "INTEGER", false, null, 1), mkCol(1, "identity_hash", "TEXT", false)],
          [[42, "9f8c2b10e43a77d81c2b90e4a1f62b10"]],
        ),
        v_pending_orders: mkTbl(
          "v_pending_orders",
          "view",
          "CREATE VIEW \"v_pending_orders\" AS SELECT order_id, discount_cents, sync_state FROM checkout_orders WHERE sync_state != 'SYNCED'",
          [
            mkCol(0, "order_id", "TEXT", false),
            mkCol(1, "discount_cents", "INTEGER", false),
            mkCol(2, "sync_state", "TEXT", false),
          ],
          [["ORD-2025-8841", -9900, "PENDING_LOCK"]],
        ),
      },
    },
    "sqlcipher_vault.db": {
      info: { name: "sqlcipher_vault.db", source: "registered", writable: true, sizeBytes: 65536 },
      version: 3,
      tables: {
        cached_tokens: mkTbl(
          "cached_tokens",
          "table",
          'CREATE TABLE "cached_tokens" ("slot_id" TEXT PRIMARY KEY NOT NULL, "scope" TEXT NOT NULL, "expires_epoch_s" INTEGER NOT NULL, "rotated" INTEGER NOT NULL)',
          [
            mkCol(0, "slot_id", "TEXT", true, null, 1),
            mkCol(1, "scope", "TEXT"),
            mkCol(2, "expires_epoch_s", "INTEGER"),
            mkCol(3, "rotated", "INTEGER", true, "0"),
          ],
          [
            ["primary_session", "profile:read orders:write", 1745500000, 0],
            ["device_attest", "integrity:basic", 1748100000, 1],
          ],
        ),
      },
    },
  };

  const kvStores = {
    SP: {
      auth_prefs: mkKv([
        ["last_login_email", "STRING", "alex@acme-shop.dev"],
        ["biometric_enabled", "BOOLEAN", true],
        ["token_retry_count", "INT", 3],
        ["api_env", "STRING", "staging"],
        ["allowed_scopes", "STRING_SET", ["profile:read", "orders:write"]],
      ]),
      feature_flags: mkKv([
        ["compose_checkout_v2", "BOOLEAN", true],
        ["promo_banner_enabled", "BOOLEAN", true],
        ["payment_timeout_ms", "LONG", 15000],
        ["ab_discount_ratio", "FLOAT", 0.15],
      ]),
    },
    DATASTORE: {
      user_prefs: mkKv([
        ["theme_mode", "STRING", "system"],
        ["locale_override", "STRING", "auto"],
        ["cart_badge_count", "INT", 2],
        ["fx_usd_rate", "DOUBLE", 1.0],
        ["push_opt_in", "BOOLEAN", true],
      ]),
    },
    MMKV: {
      "mmkv.default": mkMmkv([
        ["refresh_token", "STRING", "", 0, { utf8: "" }],
        [
          "access_token",
          "STRING",
          "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3NDU1MDAwMDB9.expired",
          53,
          { utf8: "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3NDU1MDAwMDB9.expired" },
        ],
        ["session_expires_at", "LONG", 1745500000, 8, { int64: "1745500000", int32: 1745500000 }],
        ["retry_backoff_ms", "INT", 1200, 4, { int32: 1200, bool: true }],
        ["is_guest_session", "BOOLEAN", false, 1, { bool: false, int32: 0 }],
      ]),
    },
  };

  const fsRoots = {
    files: {
      "config/feature_flags.json": mkFile(120_000, {
        composeCheckoutV2: true,
        promoBannerEnabled: true,
        enforceNonNegativeDiscount: true,
        apiBaseUrl: "https://api.acme-shop.dev",
      }),
      "config/api_endpoints.json": mkFile(300_000, {
        staging: "https://api.acme-shop.dev",
        "prod-canary": "https://canary.acme-shop.dev",
        "mock-local": "http://127.0.0.1:18080",
      }),
      "crash_reports/last_crash.json": mkFile(244_000, {
        pid: 18109,
        thread: "OkHttp Dispatcher",
        exception: "java.lang.IllegalStateException",
        message: "TokenRefreshInterceptor: empty refresh_token on retry",
      }),
      "session_snapshot.log": mkFile(
        45_000,
        "2025-04-25 10:18:10 [INFO] CheckoutComposeActivity resumed\n2025-04-25 10:18:14 [WARN] ORD-2025-8841 discount_cents=-9900 PENDING_LOCK\n2025-04-25 10:18:17 [ERROR] GET /api/v1/profile -> 401 TOKEN_EXPIRED\n",
      ),
      "checkout_banner.bin": mkFile(
        500_000,
        "00000000: 52 49 46 46 38 04 00 00 57 45 42 50 56 50 38 4c  RIFF8...WEBPVP8L\n00000010: 2c 04 00 00 2f d7 00 10 00 07 10 8d c2 a4 91 3e  ,.../..........>\n00000020: 44 72 6f 69 64 58 52 61 79 20 53 61 6e 64 62 6f  DroidXRay Sandbo\n00000030: 78 20 42 69 6e 61 72 79 20 50 72 65 76 69 65 77  x Binary Preview",
        { isBinary: true, sizeBytes: 1088 },
      ),
    },
    cache: {
      "http_cache/journal.txt": mkFile(
        90_000,
        "libcore.io.DiskLruCache\n1\n201105\n2\n\nCLEAN 98a4f21c 412 186\nDIRTY 77bc10e1\n",
      ),
      "image_lru_index.json": mkFile(180_000, { entries: 14, usedKb: 2480, maxKb: 16384 }),
    },
    external_files: {
      "exports/checkout_debug_dump.json": mkFile(20_000, {
        orderId: "ORD-2025-8841",
        status: "PENDING_LOCK",
        exportedBy: "DroidXRay",
      }),
    },
  };

  return {
    activeScenario: "login-401",
    activeEnv: "staging",
    nextReqSeq: 8,
    nextMockSeq: 2,
    pid: 18422,
    foregroundActivity: "com.acme.shop.checkout.CheckoutComposeActivity",
    lastCrash: {
      timestampMs: now - 244_000,
      threadName: "OkHttp Dispatcher",
      exceptionClass: "java.lang.IllegalStateException",
      message: "TokenRefreshInterceptor: empty refresh_token on retry",
      processName: "com.acme.shop.debug",
      pid: 18109,
      stackTrace,
      recentLogs: preCrashLogs,
    },
    logs,
    networkRecords,
    mockRules,
    databases,
    kvStores,
    fsRoots,
  };
}
