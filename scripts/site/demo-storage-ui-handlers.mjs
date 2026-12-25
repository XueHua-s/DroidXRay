// Self-contained browser-executable KV, Sandbox FS, and UI action handlers for /demo/index.html.

export function createDemoStorageAndUiHandlers(state, uiTreeBuilder, emitSse) {
  const nowTime = (msSuffix) => `${new Date().toTimeString().slice(0, 8)}.${msSuffix}`;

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

  function findUiNode(roots, nodeId) {
    const stack = [...(roots || [])];
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node) continue;
      if (node.id === nodeId || node.testTag === nodeId) return node;
      if (Array.isArray(node.children)) {
        for (const child of node.children) stack.push(child);
      }
    }
    return null;
  }

  function handleUiDump(args) {
    const tree = uiTreeBuilder(state, args);
    return { ...tree, flutterDetected: Boolean(tree.flutterDetected) };
  }

  function handleUiPerformAction(args) {
    const action = String(args.action || "")
      .trim()
      .toLowerCase();
    const allowed = ["tap", "long_press", "swipe", "input_text", "key_event"];
    if (!allowed.includes(action)) {
      throw new Error(`ERR_INVALID_ARGUMENT: Unsupported action '${action}'.`);
    }
    const nodeId = String(args.nodeId || "").trim();
    const tree = uiTreeBuilder(state, { maxDepth: 40, includeComposeUnmerged: true });
    const targetNode = nodeId ? findUiNode(tree.roots, nodeId) : null;
    if (nodeId && !targetNode) {
      throw new Error("ERR_NODE_NOT_FOUND: Node not found; call ui_dump_hierarchy first.");
    }
    const bounds = targetNode?.bounds;
    const center = bounds
      ? [Math.round((bounds[0] + bounds[2]) / 2), Math.round((bounds[1] + bounds[3]) / 2)]
      : null;

    let res;
    if (action === "tap" || action === "long_press") {
      const hasCoords = args.x != null && args.y != null;
      if (!center && !hasCoords) {
        throw new Error("ERR_INVALID_ARGUMENT: Need nodeId or (x, y).");
      }
      const screenX = center ? center[0] : Number(args.x);
      const screenY = center ? center[1] : Number(args.y);
      const durationMs =
        action === "long_press"
          ? Math.max(100, Math.min(2000, Number(args.durationMs) || 600))
          : 42;
      res = {
        success: true,
        action,
        target: nodeId || "coords",
        strategy: "motion_event",
        screenX,
        screenY,
        durationMs,
      };
    } else if (action === "swipe") {
      const dir = String(args.direction || "")
        .trim()
        .toLowerCase();
      const hasQuad = [args.x, args.y, args.endX, args.endY].every((v) => v != null);
      if (!hasQuad && !["up", "down", "left", "right"].includes(dir)) {
        throw new Error("ERR_INVALID_ARGUMENT: swipe requires coords or direction.");
      }
      const [l, t, r, b] = bounds || [0, 0, 1080, 2400];
      const padX = Math.round((r - l) * 0.2);
      const padY = Math.round((b - t) * 0.2);
      const midX = Math.round((l + r) / 2);
      const midY = Math.round((t + b) / 2);
      const coords = hasQuad
        ? [Number(args.x), Number(args.y), Number(args.endX), Number(args.endY)]
        : dir === "up"
          ? [midX, b - padY, midX, t + padY]
          : dir === "down"
            ? [midX, t + padY, midX, b - padY]
            : dir === "left"
              ? [r - padX, midY, l + padX, midY]
              : [l + padX, midY, r - padX, midY];
      res = {
        success: true,
        action,
        target: nodeId || dir || "coords",
        strategy: "motion_event",
        screenX: coords[0],
        screenY: coords[1],
        endScreenX: coords[2],
        endScreenY: coords[3],
        durationMs: Math.max(50, Math.min(1500, Number(args.durationMs) || 300)),
      };
    } else if (action === "input_text") {
      if (args.text === undefined || args.text === null) {
        throw new Error("ERR_INVALID_ARGUMENT: input_text requires text.");
      }
      const text = String(args.text);
      res = {
        success: true,
        action,
        target: nodeId || "focused",
        strategy: nodeId.startsWith("flutter") ? "flutter_semantics_set_text" : "edit_text",
        textLength: text.length,
        durationMs: 8,
      };
    } else {
      const key = String(args.key || "")
        .trim()
        .toLowerCase();
      if (!key) throw new Error("ERR_INVALID_ARGUMENT: key_event requires key.");
      res = {
        success: true,
        action,
        target: "window",
        strategy: "dispatch_key_event",
        key,
        durationMs: 5,
      };
    }

    state.logs.push({
      timestamp: nowTime("512"),
      pid: state.pid,
      tid: state.pid,
      level: "I",
      tag: "UiActionExecutor",
      message: `Executed ${action} on ${res.target} (${res.strategy})`,
    });
    emitSse("ui_action", { action, target: res.target, timestampMs: Date.now() });
    return res;
  }

  return { handleKv, handleFs, handleUiDump, handleUiPerformAction };
}
