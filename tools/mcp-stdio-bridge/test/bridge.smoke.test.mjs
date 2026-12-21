import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const distPath = resolve(import.meta.dirname, "../dist/droidxray-bridge.mjs");

function startFakeMcpServer() {
  const seen = {
    authHeaders: [],
    sessionHeaders: [],
    methods: [],
    deletedSessions: [],
  };

  const server = createServer((req, res) => {
    if (req.url !== "/mcp") {
      res.writeHead(404).end("not found");
      return;
    }

    if (req.headers.authorization) {
      seen.authHeaders.push(req.headers.authorization);
    }

    const session = req.headers["mcp-session-id"];
    if (typeof session === "string") {
      seen.sessionHeaders.push(session);
    }

    if (req.method === "DELETE") {
      if (typeof session === "string") {
        seen.deletedSessions.push(session);
      }
      res.writeHead(204).end();
      return;
    }

    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }

    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      seen.methods.push(payload.method);

      if (payload.method === "initialize") {
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Mcp-Session-Id": "sess-42",
        });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              protocolVersion: "2025-03-26",
              serverInfo: { name: "droidxray-fake", version: "0.1.0" },
              capabilities: { tools: {} },
            },
          }),
        );
        return;
      }

      if (payload.method === "notifications/initialized") {
        res.writeHead(202).end();
        return;
      }

      if (payload.method === "tools/list") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        });
        const ssePayload = JSON.stringify({
          jsonrpc: "2.0",
          id: payload.id,
          result: {
            tools: [{ name: "app_get_overview", description: "Fake overview tool" }],
          },
        });
        res.write(`event: message\ndata: ${ssePayload}\n\n`);
        res.end();
        return;
      }

      if (payload.method === "fail/500") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("simulated internal error");
        return;
      }

      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "unexpected method" }));
    });
  });

  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Failed to bind fake server");
      }
      resolvePromise({
        server,
        port: address.port,
        url: `http://127.0.0.1:${address.port}/mcp`,
        seen,
      });
    });
  });
}

function runBridge(args, messages, envOverrides = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [distPath, ...args], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...envOverrides },
    });

    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    for (const msg of messages) {
      child.stdin.write(`${JSON.stringify(msg)}\n`);
    }
    child.stdin.end();

    child.once("error", rejectRun);
    child.once("close", (exitCode) => {
      resolveRun({ exitCode, stdout, stderr });
    });
  });
}

function createFakeAdb() {
  const dir = mkdtempSync(join(tmpdir(), "droidxray-bridge-adb-"));
  const logPath = join(dir, "adb.log");
  const binPath = join(dir, "fake-adb.sh");
  writeFileSync(binPath, '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$FAKE_ADB_LOG"\nexit 0\n', "utf8");
  chmodSync(binPath, 0o755);

  return {
    binPath,
    logPath,
    readCalls() {
      try {
        return readFileSync(logPath, "utf8").trim().split("\n").filter(Boolean);
      } catch {
        return [];
      }
    },
    cleanup() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

function createInteractiveBridge(args, envOverrides = {}) {
  const child = spawn(process.execPath, [distPath, ...args], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, ...envOverrides },
  });

  let stdoutBuf = "";
  let stderr = "";
  const pendingLines = [];
  const waiters = [];

  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk;
    const parts = stdoutBuf.split("\n");
    stdoutBuf = parts.pop() ?? "";
    for (const line of parts) {
      if (line.trim().length === 0) {
        continue;
      }
      const nextWaiter = waiters.shift();
      if (nextWaiter) {
        nextWaiter(line);
      } else {
        pendingLines.push(line);
      }
    }
  });

  const exitPromise = new Promise((resolveExit, rejectExit) => {
    child.once("error", rejectExit);
    child.once("close", (exitCode) => {
      resolveExit({ exitCode, stderr });
    });
  });

  return {
    send(message) {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    },
    nextJsonResponse(timeoutMs = 5_000) {
      if (pendingLines.length > 0) {
        return Promise.resolve(JSON.parse(pendingLines.shift()));
      }
      return new Promise((resolveLine, rejectLine) => {
        const timer = setTimeout(() => {
          rejectLine(new Error(`Timed out waiting for bridge stdout; stderr=${stderr}`));
        }, timeoutMs);
        waiters.push((line) => {
          clearTimeout(timer);
          resolveLine(JSON.parse(line));
        });
      });
    },
    async close() {
      child.stdin.end();
      return exitPromise;
    },
    getStderr() {
      return stderr;
    },
  };
}

function listenOnPort(server, port) {
  return new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", rejectListen);
      resolveListen();
    });
  });
}

test("forwards JSON-RPC, persists Mcp-Session-Id, handles 202 and SSE responses", async () => {
  const { server, url, seen } = await startFakeMcpServer();

  try {
    const { exitCode, stdout, stderr } = await runBridge(
      ["--url", url, "--token", "secret-token"],
      [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-03-26", clientInfo: { name: "smoke", version: "1.0" } },
        },
        {
          jsonrpc: "2.0",
          method: "notifications/initialized",
        },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
          params: {},
        },
      ],
    );

    assert.equal(exitCode, 0, `bridge exited non-zero, stderr=${stderr}`);
    assert.equal(stderr, "", `expected clean stderr, got: ${stderr}`);

    const responseLines = stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));

    assert.equal(responseLines.length, 2, "202 notification should not emit a stdout line");
    assert.equal(responseLines[0].id, 1);
    assert.equal(responseLines[0].result.serverInfo.name, "droidxray-fake");
    assert.equal(responseLines[1].id, 2);
    assert.equal(responseLines[1].result.tools[0].name, "app_get_overview");

    assert.deepEqual(seen.methods, ["initialize", "notifications/initialized", "tools/list"]);
    assert.equal(
      seen.authHeaders.every((h) => h === "Bearer secret-token"),
      true,
    );
    assert.equal(seen.authHeaders.length, 4, "Bearer token sent on 3 POSTs + 1 DELETE");
    assert.deepEqual(seen.sessionHeaders, ["sess-42", "sess-42", "sess-42"]);
    assert.deepEqual(seen.deletedSessions, ["sess-42"]);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

test("supports DROIDXRAY_URL/DROIDXRAY_TOKEN env vars and routes HTTP errors to stderr + JSON-RPC error", async () => {
  const { server, url, seen } = await startFakeMcpServer();

  try {
    const { exitCode, stdout, stderr } = await runBridge(
      [],
      [{ jsonrpc: "2.0", id: 9, method: "fail/500" }],
      { DROIDXRAY_URL: url, DROIDXRAY_TOKEN: "env-token" },
    );

    assert.equal(exitCode, 0);
    assert.match(stderr, /\[droidxray-bridge\] HTTP 500/);

    const lines = stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    assert.equal(lines.length, 1);
    assert.equal(lines[0].id, 9);
    assert.equal(lines[0].error.code, -32000);
    assert.match(lines[0].error.message, /HTTP 500/);
    assert.deepEqual(seen.authHeaders, ["Bearer env-token"]);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

test("survives app crash-restart mid-session via auto adb forward and transparent session re-handshake", async () => {
  const fakeAdb = createFakeAdb();
  let serverV2 = null;
  let rebootTimer = null;

  const v2Seen = {
    methods: [],
    initParams: [],
    sessionHeaders: [],
    deletedSessions: [],
  };
  let v2CurrentSession = "session-v2";
  const v2ValidSessions = new Set();

  function createRestartedServer() {
    return createServer((req, res) => {
      if (req.url !== "/mcp") {
        res.writeHead(404).end("not found");
        return;
      }

      const session = req.headers["mcp-session-id"];
      if (req.method === "DELETE") {
        if (typeof session === "string") {
          v2Seen.deletedSessions.push(session);
        }
        res.writeHead(204).end();
        return;
      }

      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        v2Seen.methods.push(payload.method);
        if (typeof session === "string") {
          v2Seen.sessionHeaders.push(session);
        }

        if (payload.method === "initialize") {
          v2Seen.initParams.push(payload.params);
          const issued = v2CurrentSession;
          v2ValidSessions.add(issued);
          res.writeHead(200, {
            "Content-Type": "application/json",
            "Mcp-Session-Id": issued,
          });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: payload.id,
              result: {
                protocolVersion: "2025-03-26",
                serverInfo: { name: "droidxray-v2", version: "2.0.0" },
                capabilities: { tools: {} },
              },
            }),
          );
          return;
        }

        if (typeof session !== "string" || !v2ValidSessions.has(session)) {
          res.writeHead(404, { "Content-Type": "text/plain" });
          res.end("unknown or expired session");
          return;
        }

        if (payload.method === "notifications/initialized") {
          res.writeHead(202).end();
          return;
        }

        if (payload.method === "tools/call") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: payload.id,
              result: {
                serverVersion: "v2",
                sessionId: session,
                tool: payload.params?.name,
              },
            }),
          );
          return;
        }

        res.writeHead(400).end("unexpected method");
      });
    });
  }

  let port = 0;
  const serverV1 = createServer((req, res) => {
    if (req.url !== "/mcp" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }

    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));

      if (payload.method === "initialize") {
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Mcp-Session-Id": "session-v1",
        });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              protocolVersion: "2025-03-26",
              serverInfo: { name: "droidxray-v1", version: "1.0.0" },
              capabilities: { tools: {} },
            },
          }),
        );
        return;
      }

      if (payload.method === "notifications/initialized") {
        res.writeHead(202).end();
        return;
      }

      if (payload.method === "tools/call" && payload.params?.name === "ping") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: { serverVersion: "v1", sessionId: req.headers["mcp-session-id"] },
          }),
        );
        return;
      }

      if (payload.method === "tools/call" && payload.params?.name === "crash_and_restart") {
        serverV1.closeAllConnections();
        serverV1.close(() => {
          rebootTimer = setTimeout(() => {
            serverV2 = createRestartedServer();
            void listenOnPort(serverV2, port);
          }, 350);
        });
        return;
      }

      res.writeHead(400).end("unexpected v1 method");
    });
  });

  await listenOnPort(serverV1, 0);
  const address = serverV1.address();
  assert.ok(address && typeof address !== "string");
  port = address.port;

  const url = `http://127.0.0.1:${port}/mcp`;
  const bridge = createInteractiveBridge(
    ["--url", url, "--adb-bin", fakeAdb.binPath, "--retry-window-ms", "4000"],
    { FAKE_ADB_LOG: fakeAdb.logPath },
  );

  try {
    const clientInitParams = {
      protocolVersion: "2025-03-26",
      clientInfo: { name: "resilience-test", version: "1.0" },
    };

    bridge.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: clientInitParams });
    const initResp = await bridge.nextJsonResponse();
    assert.equal(initResp.id, 1);
    assert.equal(initResp.result.serverInfo.name, "droidxray-v1");

    bridge.send({ jsonrpc: "2.0", method: "notifications/initialized" });

    bridge.send({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "ping" },
    });
    const pingResp = await bridge.nextJsonResponse();
    assert.equal(pingResp.id, 2);
    assert.equal(pingResp.result.serverVersion, "v1");
    assert.equal(pingResp.result.sessionId, "session-v1");

    // Trigger abrupt mid-request crash on v1, 350ms downtime, then v2 boots on same port.
    bridge.send({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "crash_and_restart" },
    });
    const recoveredResp = await bridge.nextJsonResponse();
    assert.equal(recoveredResp.id, 3);
    assert.equal(
      recoveredResp.error,
      undefined,
      `expected zero JSON-RPC error: ${JSON.stringify(recoveredResp)}`,
    );
    assert.deepEqual(recoveredResp.result, {
      serverVersion: "v2",
      sessionId: "session-v2",
      tool: "crash_and_restart",
    });

    // Also verify silent session eviction (HTTP 404) transparently re-handshakes to session-v3.
    v2ValidSessions.clear();
    v2CurrentSession = "session-v3";
    bridge.send({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "after_404_eviction" },
    });
    const evictedResp = await bridge.nextJsonResponse();
    assert.equal(evictedResp.id, 4);
    assert.equal(
      evictedResp.error,
      undefined,
      `expected zero JSON-RPC error: ${JSON.stringify(evictedResp)}`,
    );
    assert.deepEqual(evictedResp.result, {
      serverVersion: "v2",
      sessionId: "session-v3",
      tool: "after_404_eviction",
    });

    const { exitCode } = await bridge.close();
    assert.equal(exitCode, 0, `bridge exited non-zero, stderr=${bridge.getStderr()}`);

    const adbCalls = fakeAdb.readCalls();
    const expectedForward = `forward tcp:${port} tcp:${port}`;
    assert.ok(
      adbCalls.filter((call) => call === expectedForward).length >= 2,
      `expected proactive + reactive "${expectedForward}", got: ${JSON.stringify(adbCalls)}`,
    );

    assert.deepEqual(v2Seen.initParams, [clientInitParams, clientInitParams]);
    assert.deepEqual(v2Seen.methods, [
      "initialize",
      "notifications/initialized",
      "tools/call",
      "tools/call",
      "initialize",
      "notifications/initialized",
      "tools/call",
    ]);
    assert.deepEqual(v2Seen.deletedSessions, ["session-v3"]);
  } finally {
    if (rebootTimer) {
      clearTimeout(rebootTimer);
    }
    serverV1.closeAllConnections();
    await new Promise((r) => serverV1.close(r));
    if (serverV2) {
      serverV2.closeAllConnections();
      await new Promise((r) => serverV2.close(r));
    }
    fakeAdb.cleanup();
  }
});

test("parses --no-adb, --serial, --retry-window-ms, --adb-bin flags and prints complete --help", async () => {
  const helpOutput = execFileSync(process.execPath, [distPath, "--help"], {
    encoding: "utf8",
  });
  for (const token of [
    "droidxray-bridge",
    "--url",
    "--token",
    "--no-adb",
    "--serial",
    "--retry-window-ms",
    "--adb-bin",
    "DROIDXRAY_NO_ADB",
    "ANDROID_SERIAL",
    "DROIDXRAY_RETRY_WINDOW_MS",
    "DROIDXRAY_ADB_BIN",
  ]) {
    assert.ok(helpOutput.includes(token), `expected --help to include ${token}`);
  }

  const fakeAdb = createFakeAdb();
  const { server, port, url } = await startFakeMcpServer();

  try {
    // 1. --serial passes `-s <serial>` to adb forward.
    const serialRun = await runBridge(
      ["--url", url, "--serial", "emulator-5554", "--adb-bin", fakeAdb.binPath],
      [{ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }],
      { FAKE_ADB_LOG: fakeAdb.logPath },
    );
    assert.equal(serialRun.exitCode, 0, `stderr=${serialRun.stderr}`);
    assert.deepEqual(fakeAdb.readCalls(), [`-s emulator-5554 forward tcp:${port} tcp:${port}`]);

    // 2. --no-adb and DROIDXRAY_NO_ADB=1 prevent invoking adb even on loopback targets.
    const noAdbLogPath = `${fakeAdb.logPath}.noadb`;
    const noAdbRun = await runBridge(
      ["--url", url, "--no-adb", "--adb-bin", fakeAdb.binPath],
      [{ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }],
      { FAKE_ADB_LOG: noAdbLogPath },
    );
    assert.equal(noAdbRun.exitCode, 0, `stderr=${noAdbRun.stderr}`);
    assert.throws(
      () => readFileSync(noAdbLogPath, "utf8"),
      "adb must not run when --no-adb is set",
    );

    const noAdbEnvRun = await runBridge(
      ["--url", url, "--adb-bin", fakeAdb.binPath],
      [{ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }],
      { DROIDXRAY_NO_ADB: "1", FAKE_ADB_LOG: noAdbLogPath },
    );
    assert.equal(noAdbEnvRun.exitCode, 0, `stderr=${noAdbEnvRun.stderr}`);
    assert.throws(
      () => readFileSync(noAdbLogPath, "utf8"),
      "adb must not run when DROIDXRAY_NO_ADB=1 is set",
    );
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
    fakeAdb.cleanup();
  }

  // 3. --retry-window-ms 0 disables retries and fails fast on a closed port,
  //    and a missing adb binary logs gracefully to stderr without crashing.
  const closedPortServer = createServer();
  await listenOnPort(closedPortServer, 0);
  const closedAddr = closedPortServer.address();
  assert.ok(closedAddr && typeof closedAddr !== "string");
  const closedUrl = `http://127.0.0.1:${closedAddr.port}/mcp`;
  await new Promise((resolveClose) => closedPortServer.close(resolveClose));

  const startedAt = Date.now();
  const fastFail = await runBridge(
    [
      "--url",
      closedUrl,
      "--adb-bin",
      "/nonexistent/droidxray-missing-adb",
      "--retry-window-ms",
      "0",
    ],
    [{ jsonrpc: "2.0", id: 7, method: "tools/list", params: {} }],
  );
  const elapsedMs = Date.now() - startedAt;
  assert.equal(fastFail.exitCode, 0);
  assert.ok(elapsedMs < 2_000, `expected fast fail with --retry-window-ms 0, took ${elapsedMs}ms`);
  assert.match(fastFail.stderr, /adb forward tcp:\d+ failed/);
  const fastFailResponse = JSON.parse(fastFail.stdout.trim());
  assert.equal(fastFailResponse.id, 7);
  assert.equal(fastFailResponse.error.code, -32000);
  assert.match(fastFailResponse.error.message, /HTTP transport error/);

  // 4. Invalid --retry-window-ms fails cleanly with non-zero exit code.
  const invalidFlag = await runBridge(["--retry-window-ms=not-a-number"], []);
  assert.notEqual(invalidFlag.exitCode, 0);
  assert.match(invalidFlag.stderr, /Invalid --retry-window-ms value/);
});
