import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { resolve } from "node:path";
import test from "node:test";

const distPath = resolve(import.meta.dirname, "../dist/droidmcp-bridge.mjs");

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
              serverInfo: { name: "droidmcp-fake", version: "0.1.0" },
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
    assert.equal(responseLines[0].result.serverInfo.name, "droidmcp-fake");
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

test("supports DROIDMCP_URL/DROIDMCP_TOKEN env vars and routes HTTP errors to stderr + JSON-RPC error", async () => {
  const { server, url, seen } = await startFakeMcpServer();

  try {
    const { exitCode, stdout, stderr } = await runBridge(
      [],
      [{ jsonrpc: "2.0", id: 9, method: "fail/500" }],
      { DROIDMCP_URL: url, DROIDMCP_TOKEN: "env-token" },
    );

    assert.equal(exitCode, 0);
    assert.match(stderr, /\[droidmcp-bridge\] HTTP 500/);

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
