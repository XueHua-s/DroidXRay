import { createInitialDemoState } from "./demo-scenarios.mjs";
import { createDemoUiTree, renderAndroidScreenBlob } from "./demo-screen-renderer.mjs";
import { createDemoSqlEngine } from "./demo-sql-engine.mjs";
import { createDemoStorageAndUiHandlers } from "./demo-storage-ui-handlers.mjs";
import { createDemoToolDispatcher } from "./demo-tool-handlers.mjs";
import { createDemoToolDescriptors } from "./demo-tool-schemas.mjs";

function installDemoMockTransport(config) {
  const LOCALE_MAP = {
    en: "en",
    "en-us": "en",
    "en-gb": "en",
    zh: "zh-CN",
    "zh-cn": "zh-CN",
    "zh-hans": "zh-CN",
    "zh-tw": "zh-TW",
    "zh-hant": "zh-TW",
    "zh-hk": "zh-TW",
    ja: "ja",
    "ja-jp": "ja",
    ko: "ko",
    "ko-kr": "ko",
    es: "es",
    fr: "fr",
    de: "de",
  };
  try {
    const langParam = new URLSearchParams(window.location.search).get("lang");
    const normalized = langParam ? LOCALE_MAP[langParam.trim().toLowerCase()] : null;
    if (normalized) {
      window.localStorage.setItem("droidxray.locale", normalized);
      document.documentElement.lang = normalized;
    }
  } catch {
    // Ignore restricted storage contexts.
  }

  const state = createInitialDemoState();
  const tools = createDemoToolDescriptors();
  const sqlEngine = createDemoSqlEngine();
  const encoder = new TextEncoder();
  const sseSubscribers = new Set();

  function emitSse(topic, data) {
    const bytes = encoder.encode(`event: ${topic}\ndata: ${JSON.stringify(data)}\n\n`);
    for (const ctrl of sseSubscribers) {
      try {
        ctrl.enqueue(bytes);
      } catch {
        sseSubscribers.delete(ctrl);
      }
    }
  }

  const storageUi = createDemoStorageAndUiHandlers(state, createDemoUiTree, emitSse);
  const callTool = createDemoToolDispatcher(state, sqlEngine, storageUi, emitSse);

  function buildSqliteBlob(dbName) {
    const hdr = new Uint8Array(128);
    const magic = "SQLite format 3\0";
    for (let i = 0; i < magic.length; i += 1) hdr[i] = magic.charCodeAt(i);
    hdr[16] = 0x10;
    hdr[18] = 1;
    hdr[19] = 1;
    const dump = JSON.stringify(state.databases[dbName] || { dbName }, null, 2);
    return new Blob([hdr, encoder.encode(`\n${dump}\n`)], { type: "application/octet-stream" });
  }

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const rawUrl =
      typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
    const parsed = new URL(rawUrl, window.location.href);
    if (parsed.origin !== window.location.origin || !parsed.pathname.includes("/api/v1/")) {
      return nativeFetch(input, init);
    }

    if (parsed.pathname.endsWith("/api/v1/events")) {
      let ctrlRef = null;
      const stream = new ReadableStream({
        start(controller) {
          ctrlRef = controller;
          sseSubscribers.add(controller);
          controller.enqueue(encoder.encode(": connected\n\n"));
          init?.signal?.addEventListener(
            "abort",
            () => {
              sseSubscribers.delete(controller);
              try {
                controller.close();
              } catch {
                // Already closed.
              }
            },
            { once: true },
          );
        },
        cancel() {
          if (ctrlRef) sseSubscribers.delete(ctrlRef);
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
      });
    }

    if (parsed.pathname.endsWith("/api/v1/ui/screenshot")) {
      const blob = await renderAndroidScreenBlob(state);
      return new Response(blob, {
        status: 200,
        headers: {
          "Content-Type": blob.type || "image/png",
          "X-DroidXRay-Screen-Width": "1080",
          "X-DroidXRay-Screen-Height": "2400",
          "X-DroidXRay-Capture-Mode": "pixel_copy",
          "X-DroidXRay-Capture-Ms": "4",
        },
      });
    }

    if (parsed.pathname.endsWith("/api/v1/files/download")) {
      const fileObj =
        state.fsRoots[parsed.searchParams.get("root") || "files"]?.[
          parsed.searchParams.get("path") || ""
        ];
      if (!fileObj) return new Response("File not found", { status: 404 });
      return new Response(fileObj.content || "", {
        status: 200,
        headers: { "Content-Type": "application/octet-stream" },
      });
    }

    if (parsed.pathname.endsWith("/api/v1/db/download")) {
      const dbName = parsed.searchParams.get("dbName") || "shop_room.db";
      return new Response(buildSqliteBlob(dbName), {
        status: 200,
        headers: { "Content-Type": "application/octet-stream" },
      });
    }

    if (parsed.pathname.endsWith("/api/v1/rpc")) {
      const req = JSON.parse(typeof init?.body === "string" ? init.body : "{}");
      let body;
      if (req.method === "tools/list") {
        body = { jsonrpc: "2.0", id: req.id ?? 1, result: { tools } };
      } else if (req.method === "tools/call") {
        try {
          const data = callTool(req.params?.name, req.params?.arguments);
          body = {
            jsonrpc: "2.0",
            id: req.id ?? 1,
            result: { content: [{ type: "text", text: JSON.stringify(data) }], isError: false },
          };
        } catch (err) {
          body = {
            jsonrpc: "2.0",
            id: req.id ?? 1,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    error: {
                      code: "SANDBOX_ERROR",
                      message: err instanceof Error ? err.message : String(err),
                    },
                  }),
                },
              ],
              isError: true,
            },
          };
        }
      } else {
        body = { jsonrpc: "2.0", id: req.id ?? 1, result: { ok: true } };
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    return nativeFetch(input, init);
  };

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!target || target.dataset.dxSyntheticDownload === "1") return;
      const href = target.getAttribute("href") || "";
      if (!href.includes("/api/v1/db/download")) return;
      event.preventDefault();
      event.stopPropagation();
      const dbName = new URL(href, window.location.href).searchParams.get("dbName") || "shop.db";
      const url = URL.createObjectURL(buildSqliteBlob(dbName));
      const a = document.createElement("a");
      a.href = url;
      a.download = dbName;
      a.dataset.dxSyntheticDownload = "1";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    true,
  );

  const NativeXhr = window.XMLHttpRequest;
  window.XMLHttpRequest = function PatchedXhr() {
    const inner = new NativeXhr();
    let mockUrl = null;
    const upload = {};
    const proxy = {
      readyState: 0,
      status: 0,
      statusText: "",
      responseText: "",
      onload: null,
      onerror: null,
      upload,
      open(method, url, asyncFlag) {
        const parsed = new URL(String(url), window.location.href);
        if (
          parsed.origin === window.location.origin &&
          parsed.pathname.endsWith("/api/v1/files/upload")
        ) {
          mockUrl = parsed;
          return;
        }
        mockUrl = null;
        inner.open(method, url, asyncFlag !== false);
      },
      setRequestHeader(k, v) {
        if (!mockUrl) inner.setRequestHeader(k, v);
      },
      abort() {
        if (!mockUrl) inner.abort();
      },
      send(body) {
        if (!mockUrl) {
          inner.onload = () => {
            proxy.readyState = 4;
            proxy.status = inner.status;
            proxy.statusText = inner.statusText;
            proxy.responseText = inner.responseText;
            proxy.onload?.();
          };
          inner.onerror = () => proxy.onerror?.();
          inner.send(body);
          return;
        }
        const root = mockUrl.searchParams.get("root") || "files";
        const rel = (mockUrl.searchParams.get("path") || "uploaded.bin").replace(/^\/+|\/+$/g, "");
        const blob = body instanceof Blob ? body : new Blob([String(body ?? "")]);
        blob
          .text()
          .then((text) => {
            if (!state.fsRoots[root]) state.fsRoots[root] = {};
            state.fsRoots[root][rel] = {
              isBinary: false,
              lastModifiedMs: Date.now(),
              content: text,
              sizeBytes: blob.size,
            };
            upload.onprogress?.({ lengthComputable: true, loaded: blob.size, total: blob.size });
            proxy.readyState = 4;
            proxy.status = 200;
            proxy.statusText = "OK";
            proxy.responseText = JSON.stringify({
              root,
              relativePath: rel,
              sizeBytes: blob.size,
              success: true,
            });
            proxy.onload?.();
          })
          .catch(() => proxy.onerror?.());
      },
    };
    return proxy;
  };

  window.__DROIDXRAY_SANDBOX__ = {
    scenarios: config.scenarios,
    getState: () => state,
    setScenario(id) {
      state.activeScenario = id;
    },
  };
}

export function buildMockTransportScript(scenarios) {
  const parts = [
    createDemoToolDescriptors.toString(),
    createInitialDemoState.toString(),
    createDemoUiTree.toString(),
    renderAndroidScreenBlob.toString(),
    createDemoSqlEngine.toString(),
    createDemoStorageAndUiHandlers.toString(),
    createDemoToolDispatcher.toString(),
    installDemoMockTransport.toString(),
    `installDemoMockTransport(${JSON.stringify({ scenarios })});`,
  ];
  return `(function () {\n"use strict";\n${parts.join("\n\n")}\n})();`;
}
