// Self-contained browser-executable MCP tool call dispatcher (14 built-in + 2 custom tools).

export function createDemoToolDispatcher(state, sqlEngine, uiTreeBuilder, emitSse) {
  const SUMMARY_KEYS = [
    "requestId",
    "timestampMs",
    "method",
    "url",
    "statusCode",
    "durationMs",
    "requestBytes",
    "responseBytes",
    "contentType",
    "mocked",
    "mockRuleId",
    "error",
    "bodySkippedReason",
    "fromPreviousProcess",
    "previousPid",
  ];
  const makeSummary = (rec) => {
    const out = {};
    for (const k of SUMMARY_KEYS) if (rec[k] !== undefined) out[k] = rec[k];
    return out;
  };
  const nowTime = (msSuffix) => `${new Date().toTimeString().slice(0, 8)}.${msSuffix}`;

  function buildOverview() {
    const p = (reason, details) => ({ status: "ACTIVE", reason, details });
    const c = state.lastCrash;
    return {
      app: {
        packageName: "com.acme.shop.debug",
        versionName: "2.14.0-debug",
        versionCode: 21403,
        debuggable: true,
      },
      process: {
        pid: state.pid,
        processName: "com.acme.shop.debug",
        isMainProcess: true,
        androidSdkInt: 35,
        androidRelease: "15",
        deviceModel: "Google Pixel 9 Pro",
      },
      foregroundActivity: state.foregroundActivity,
      memory: {
        usedBytes: 86_507_520,
        allocatedBytes: 134_217_728,
        maxBytes: 268_435_456,
        usedPercent: 32.2,
      },
      server: { activePort: 18080, allowLanAccess: false },
      crash: {
        hasLastCrash: true,
        lastCrashSummary: {
          timestampMs: c.timestampMs,
          threadName: c.threadName,
          exceptionClass: c.exceptionClass,
          message: c.message,
        },
      },
      discovered: {
        sqliteDatabases: Object.keys(state.databases),
        kvNamespaces: {
          sharedPreferences: Object.keys(state.kvStores.SP),
          dataStore: Object.keys(state.kvStores.DATASTORE),
          mmkv: Object.keys(state.kvStores.MMKV),
        },
      },
      probes: {
        overview_logcat: p("Single-PID logcat ring buffer & crash snapshot hydrated.", {
          pid: String(state.pid),
          buffered: String(state.logs.length),
        }),
        network: p("OkHttp interceptor active with 4 MB ring buffer & live mock.", {
          env: state.activeEnv,
          mocks: String(state.mockRules.length),
        }),
        sqlite: p("Auto-discovered Room SQLite & registered SQLCipher databases.", {
          dbs: String(Object.keys(state.databases).length),
          wal: "ON",
        }),
        kv: p("SharedPreferences, DataStore & Tencent MMKV bridges ready.", {
          sp: "2",
          ds: "1",
          mmkv: "1",
        }),
        files: p("Canonical sandbox explorer for files, cache & external_files.", {
          roots: "3",
          maxMb: "32",
        }),
        ui_tree: p("Fused Android View + Jetpack Compose semantics & PixelCopy.", {
          screen: "1080x2400",
          captureMs: "4",
        }),
      },
    };
  }

  function pushNetworkRecord(fields) {
    const rec = {
      requestId: `req_${String(state.nextReqSeq++).padStart(3, "0")}`,
      timestampMs: Date.now(),
      requestBytes: 0,
      contentType: "application/json",
      mocked: false,
      mockRuleId: null,
      error: null,
      bodySkippedReason: null,
      requestHeaders: { Authorization: "Bearer ***REDACTED***" },
      requestBody: null,
      responseHeaders: { "Content-Type": "application/json" },
      ...fields,
    };
    rec.responseBytes = (rec.responseBody || "").length;
    state.networkRecords.unshift(rec);
    emitSse("network_recorded", makeSummary(rec));
    return rec;
  }

  function handleNetwork(name, args) {
    if (name === "network_list_recent") {
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
      const urlContains = String(args.urlContains || "").toLowerCase();
      const method = String(args.method || "").toUpperCase();
      const code = args.statusCode != null ? Number(args.statusCode) : null;
      const filtered = state.networkRecords.filter(
        (r) =>
          (!urlContains || r.url.toLowerCase().includes(urlContains)) &&
          (!method || r.method.toUpperCase() === method) &&
          (code === null || r.statusCode === code) &&
          (!args.onlyErrors || Boolean(r.error) || r.statusCode === null || r.statusCode >= 400),
      );
      const used = state.networkRecords.reduce(
        (s, r) => s + r.requestBytes + r.responseBytes + 512,
        0,
      );
      return {
        available: true,
        totalBuffered: state.networkRecords.length,
        bufferBytesUsed: used,
        bufferBytesMax: 4_194_304,
        activeMockCount: state.mockRules.length,
        records: filtered.slice(0, limit).map(makeSummary),
      };
    }
    if (name === "network_get_detail") {
      const rec = state.networkRecords.find((r) => r.requestId === args.requestId);
      if (!rec) throw new Error(`Network record not found: ${args.requestId}`);
      const off = Math.max(0, Number(args.bodyOffset) || 0);
      const max = Math.max(256, Math.min(24576, Number(args.maxBodyLength) || 20480));
      const full = rec.responseBody || "";
      const slice = full.slice(off, off + max);
      const next = off + slice.length < full.length ? off + slice.length : null;
      return {
        ...rec,
        requestBodyTruncated: false,
        capturedResponseBytes: full.length,
        bodyOffset: off,
        returnedBodyLength: slice.length,
        truncated: next !== null,
        nextBodyOffset: next,
        responseBody: slice,
      };
    }
    if (name === "network_upsert_mock_rule") {
      const pattern = String(args.urlPattern || "").trim();
      if (!pattern) throw new Error("urlPattern is required.");
      const ruleId = String(args.ruleId || "").trim() || `mock_${state.nextMockSeq++}`;
      const times = args.times !== undefined ? Number(args.times) : -1;
      const headers =
        args.responseHeaders && typeof args.responseHeaders === "object"
          ? args.responseHeaders
          : { "Content-Type": "application/json" };
      const rule = {
        ruleId,
        method: String(args.method || "ANY").toUpperCase(),
        urlPattern: pattern,
        statusCode: Number(args.statusCode) || 200,
        responseHeaders: headers,
        responseBody: String(args.responseBody ?? '{"ok":true}'),
        delayMs: Math.max(0, Number(args.delayMs) || 0),
        times,
        remainingTimes: times > 0 ? Math.max(0, times - 1) : -1,
        hitCount: 1,
        createdAtMs: Date.now(),
      };
      const idx = state.mockRules.findIndex((r) => r.ruleId === ruleId);
      if (idx >= 0) {
        rule.hitCount = state.mockRules[idx].hitCount + 1;
        state.mockRules[idx] = rule;
      } else {
        state.mockRules.unshift(rule);
      }
      const cleanPath = pattern.replace(/^regex:/, "");
      const replayUrl = pattern.startsWith("http")
        ? pattern
        : `https://api.acme-shop.dev${cleanPath.startsWith("/") ? "" : "/"}${cleanPath}`;
      const rec = pushNetworkRecord({
        method: rule.method === "ANY" ? "GET" : rule.method,
        url: replayUrl,
        statusCode: rule.statusCode,
        durationMs: Math.max(6, rule.delayMs || 12),
        contentType: headers["Content-Type"] || "application/json",
        mocked: true,
        mockRuleId: rule.ruleId,
        requestHeaders: { Authorization: "Bearer ***REDACTED***", "X-Mock-Replay": "sandbox" },
        responseHeaders: { ...headers, "X-DroidXRay-Mock-Rule": rule.ruleId },
        responseBody: rule.responseBody,
      });
      emitSse("mock_matched", {
        ruleId: rule.ruleId,
        requestId: rec.requestId,
        method: rec.method,
        url: rec.url,
        statusCode: rec.statusCode,
        remainingTimes: rule.remainingTimes,
        timestampMs: rec.timestampMs,
      });
      return { rule };
    }
    if (args.clearAll) {
      const removedCount = state.mockRules.length;
      state.mockRules = [];
      return { removedCount, rules: [] };
    }
    if (args.ruleId) {
      const before = state.mockRules.length;
      state.mockRules = state.mockRules.filter((r) => r.ruleId !== args.ruleId);
      return { removedCount: before - state.mockRules.length, rules: state.mockRules };
    }
    return { rules: state.mockRules };
  }

  function handleKv(name, args) {
    if (name === "kv_list_stores_and_keys") {
      if (!args.engine || !args.storeName) {
        const stores = [];
        for (const eng of ["SP", "DATASTORE", "MMKV"]) {
          for (const [storeName, entries] of Object.entries(state.kvStores[eng])) {
            stores.push({ engine: eng, storeName, available: true, entryCount: entries.length });
          }
        }
        return { stores };
      }
      const bucket = state.kvStores[args.engine]?.[args.storeName];
      if (!bucket) throw new Error(`KV store not found: ${args.engine}/${args.storeName}`);
      const q = String(args.keyContains || "").toLowerCase();
      const filtered = q ? bucket.filter((e) => e.key.toLowerCase().includes(q)) : bucket;
      const offset = Math.max(0, Number(args.offset) || 0);
      const limit = Math.max(1, Math.min(300, Number(args.limit) || 100));
      const entries = filtered.slice(offset, offset + limit);
      return {
        engine: args.engine,
        storeName: args.storeName,
        totalKeys: filtered.length,
        offset,
        limit,
        hasMore: offset + entries.length < filtered.length,
        entries,
      };
    }
    const eng = String(args.engine || "");
    const storeName = String(args.storeName || "");
    const action = String(args.action || "");
    const bucket = state.kvStores[eng]?.[storeName];
    if (!bucket) throw new Error(`KV store not found: ${eng}/${storeName}`);
    if (action === "CLEAR_STORE") {
      state.kvStores[eng][storeName] = [];
      return { engine: eng, storeName, action, success: true };
    }
    const key = String(args.key || "").trim();
    if (!key) throw new Error("key is required.");
    if (action === "REMOVE") {
      state.kvStores[eng][storeName] = bucket.filter((e) => e.key !== key);
      return { engine: eng, storeName, action, key, success: true };
    }
    const valueType = String(args.valueType || "STRING");
    if (eng === "SP" && valueType === "DOUBLE") {
      throw new Error("SharedPreferences does not natively support DOUBLE.");
    }
    const next = { key, valueType, value: args.value };
    if (eng === "MMKV") {
      const strVal = String(args.value ?? "");
      next.typeHint = "raw_mmkv";
      next.rawByteLength = strVal.length;
      next.candidates =
        valueType === "BOOLEAN"
          ? { bool: Boolean(args.value), int32: args.value ? 1 : 0 }
          : valueType === "INT" || valueType === "LONG"
            ? { int32: Number(args.value), int64: String(args.value) }
            : { utf8: strVal };
    }
    const idx = bucket.findIndex((e) => e.key === key);
    if (idx >= 0) bucket[idx] = next;
    else bucket.push(next);
    return { engine: eng, storeName, action, key, valueType, success: true };
  }

  function handleFs(name, args) {
    const root = String(args.root || "files");
    const filesMap = state.fsRoots[root];
    if (!filesMap) throw new Error(`Unknown sandbox root: ${root}`);
    const rel = String(args.relativePath || "").replace(/^\/+|\/+$/g, "");
    if (name === "fs_write_or_delete") {
      if (!rel) throw new Error("relativePath is required.");
      if (args.action === "DELETE") {
        state.fsRoots[root] = Object.fromEntries(
          Object.entries(filesMap).filter(([k]) => k !== rel && !k.startsWith(`${rel}/`)),
        );
        return { root, relativePath: rel, action: "DELETE", success: true };
      }
      const text = String(args.content ?? "");
      filesMap[rel] = {
        isBinary: args.action === "WRITE_BASE64",
        lastModifiedMs: Date.now(),
        content: text,
        sizeBytes: text.length,
      };
      return {
        root,
        relativePath: rel,
        action: args.action,
        sizeBytes: text.length,
        success: true,
      };
    }
    if (rel && filesMap[rel]) {
      const f = filesMap[rel];
      const off = Math.max(0, Number(args.offsetBytes) || 0);
      const max = Math.max(256, Math.min(24576, Number(args.maxBytes) || 16384));
      const content = f.content || "";
      const slice = content.slice(off, off + max);
      const next = off + slice.length < content.length ? off + slice.length : null;
      return {
        root,
        relativePath: rel,
        kind: "file",
        sizeBytes: f.sizeBytes ?? content.length,
        lastModifiedMs: f.lastModifiedMs,
        isBinary: Boolean(f.isBinary),
        encoding: f.isBinary ? "hex-preview" : "utf-8",
        offsetBytes: off,
        returnedBytes: slice.length,
        truncated: next !== null,
        nextOffsetBytes: next,
        content: slice,
      };
    }
    const prefix = rel ? `${rel}/` : "";
    const dirs = new Map();
    const files = [];
    for (const [fullPath, meta] of Object.entries(filesMap)) {
      if (prefix && !fullPath.startsWith(prefix)) continue;
      const rest = fullPath.slice(prefix.length);
      const slash = rest.indexOf("/");
      if (slash >= 0) {
        const dirPath = `${prefix}${rest.slice(0, slash)}`;
        dirs.set(dirPath, Math.max(dirs.get(dirPath) || 0, meta.lastModifiedMs));
      } else {
        files.push({
          name: rest,
          relativePath: fullPath,
          isDirectory: false,
          sizeBytes: meta.sizeBytes ?? (meta.content || "").length,
          lastModifiedMs: meta.lastModifiedMs,
        });
      }
    }
    const dirEntries = Array.from(dirs.entries())
      .map(([p, lm]) => ({
        name: p.split("/").pop(),
        relativePath: p,
        isDirectory: true,
        sizeBytes: 0,
        lastModifiedMs: lm,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    files.sort((a, b) => a.name.localeCompare(b.name));
    return { root, relativePath: rel, kind: "directory", entries: [...dirEntries, ...files] };
  }

  return function callTool(name, rawArgs) {
    const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
    if (name === "app_get_overview") return buildOverview();
    if (name.startsWith("network_")) return handleNetwork(name, args);
    if (name.startsWith("kv_")) return handleKv(name, args);
    if (name.startsWith("fs_")) return handleFs(name, args);
    if (name === "db_inspect_schema") {
      if (!args.dbName) return { databases: Object.values(state.databases).map((db) => db.info) };
      const db = state.databases[args.dbName];
      if (!db) throw new Error(`Database not found: ${args.dbName}`);
      return {
        dbName: args.dbName,
        source: db.info.source,
        version: db.version,
        tables: Object.values(db.tables).map(({ name: t, type, sql, columns, indexes }) => ({
          name: t,
          type,
          sql,
          columns,
          indexes,
        })),
      };
    }
    if (name === "db_execute_query") return sqlEngine.executeQuery(state, args);
    if (name === "db_execute_mutation") return sqlEngine.executeMutation(state, args);
    if (name === "ui_dump_hierarchy") return uiTreeBuilder(state, args);
    if (name === "logs_query_recent") {
      const rank = { V: 0, D: 1, I: 2, W: 3, E: 4, F: 5 };
      const minLevel = String(args.minLevel || "W").toUpperCase();
      const minRank = rank[minLevel] ?? 2;
      const tagQ = String(args.tagContains || "").toLowerCase();
      const msgQ = String(args.messageContains || "").toLowerCase();
      const limit = Math.max(1, Math.min(200, Number(args.limit) || 80));
      const matched = state.logs.filter(
        (e) =>
          (rank[e.level] ?? 2) >= minRank &&
          (!tagQ || e.tag.toLowerCase().includes(tagQ)) &&
          (!msgQ || e.message.toLowerCase().includes(msgQ)),
      );
      const entries = matched.slice(-limit);
      return {
        hasLastCrash: true,
        lastCrash: args.includeLastCrash === false ? null : state.lastCrash,
        pid: state.pid,
        minLevel,
        bufferedCount: state.logs.length,
        matchedCount: matched.length,
        returnedCount: entries.length,
        entries,
      };
    }
    if (name === "app_switch_env") {
      const env = String(args.env || "staging");
      const previousEnv = state.activeEnv;
      state.activeEnv = env;
      const urls = {
        staging: "https://api.acme-shop.dev",
        "prod-canary": "https://canary.acme-shop.dev",
        "mock-local": "http://127.0.0.1:18080",
      };
      const entry = state.kvStores.SP.auth_prefs.find((e) => e.key === "api_env");
      if (entry) entry.value = env;
      state.logs.push({
        timestamp: nowTime("120"),
        pid: state.pid,
        tid: state.pid,
        level: "I",
        tag: "EnvSwitcher",
        message: `Switched API environment ${previousEnv} -> ${env}`,
      });
      return {
        previousEnv,
        activeEnv: env,
        apiBaseUrl: urls[env] || urls.staging,
        clearHttpCache: args.clearHttpCache !== false,
      };
    }
    if (name === "auth_seed_expired_token") {
      const clearRefresh = args.clearRefreshToken !== false;
      if (clearRefresh) {
        const entry = state.kvStores.MMKV["mmkv.default"].find((e) => e.key === "refresh_token");
        if (entry) Object.assign(entry, { value: "", rawByteLength: 0, candidates: { utf8: "" } });
      }
      let simulatedRequestId = null;
      if (args.triggerProfileRequest !== false) {
        const rec = pushNetworkRecord({
          method: "GET",
          url: "https://api.acme-shop.dev/api/v1/profile",
          statusCode: 401,
          durationMs: 127,
          responseBody: JSON.stringify(
            { error: "TOKEN_EXPIRED", code: 40102, message: "Seeded expired token probe" },
            null,
            2,
          ),
        });
        simulatedRequestId = rec.requestId;
        state.logs.push({
          timestamp: nowTime("408"),
          pid: state.pid,
          tid: state.pid + 19,
          level: "E",
          tag: "TokenRefresh",
          message: `401 GET /api/v1/profile (${simulatedRequestId}): refresh_token is empty`,
        });
        emitSse("log_error", { tag: "TokenRefresh", message: "401 TOKEN_EXPIRED" });
      }
      return { store: "mmkv.default", refreshTokenCleared: clearRefresh, simulatedRequestId };
    }
    throw new Error(`Unknown MCP tool: ${name}`);
  };
}
