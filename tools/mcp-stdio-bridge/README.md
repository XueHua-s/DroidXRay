# `droidxray-mcp-bridge`

Zero-dependency Node.js (`>= 22.12.0`) MCP `stdio`-to-Streamable-HTTP bridge for **[DroidXRay](https://github.com/XueHua-s/DroidXRay)** Android in-process debugging.

While DroidXRay embeds a standard MCP Streamable HTTP server (`POST`/`DELETE /mcp`) directly inside your Android Debug process, `droidxray-mcp-bridge` (~23 KB single-file ESM bundle using only `node:*` built-ins) enables:

1. **Zero-clone `npx` setup** for `stdio`-only MCP hosts without cloning the DroidXRay repository.
2. **Automatic USB `adb forward` management** on loopback URLs (`127.0.0.1` / `localhost`), including multi-device targeting via `--serial`.
3. **Crash-surviving session recovery**: when your debugged Android app crashes, restarts, or reinstalls, the bridge transparently refreshes `adb forward`, replays the MCP `initialize` handshake against the new Android PID, and keeps your Claude Code / Cursor session unbroken.

## Quickstart (`npx`)

### Claude Code

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

### Cursor / Windsurf / Claude Desktop (`mcp.json`)

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

## Multi-Device USB & LAN Bearer Auth Examples

Target a specific USB device or emulator when multiple devices are attached:

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp",
        "--serial",
        "emulator-5554"
      ]
    }
  }
}
```

Connect over Wi-Fi / LAN when `DroidXRay.configure { allowLanAccess = true }` is enabled (`adb forward` is automatically skipped for non-loopback hosts; run `adb logcat -s DroidXRay` to inspect the active bound port `18080..18099` and copy the ephemeral LAN Bearer token):

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://192.168.1.42:18080/mcp"
      ],
      "env": {
        "DROIDXRAY_TOKEN": "<lan-bearer-token-from-logcat>"
      }
    }
  }
}
```

## CLI Options & Environment Variables

CLI flags take precedence over environment variables (`CLI flags > env > defaults`):

| Flag | Environment Variable | Default | Description |
| :--- | :--- | :--- | :--- |
| `--url <url>` | `DROIDXRAY_URL` | `http://127.0.0.1:18080/mcp` | DroidXRay MCP Streamable HTTP endpoint (`http:` or `https:`; check `adb logcat -s DroidXRay` if port `18080` auto-stepped to `18081..18099`). |
| `--serial <serial>` | `ANDROID_SERIAL` | *(auto)* | Android device serial passed to `adb -s <serial>` when forwarding ports. |
| `--token <token>` | `DROIDXRAY_TOKEN` | *(none)* | Optional `Authorization: Bearer <token>` header for non-loopback LAN sessions. |
| `--no-adb` | `DROIDXRAY_NO_ADB=1` | `false` | Disable automatic `adb forward tcp:<port> tcp:<port>` on loopback targets. |
| `--retry-window-ms <ms>` | `DROIDXRAY_RETRY_WINDOW_MS` | `8000` | Reconnect and `adb forward` retry window in milliseconds (`0` disables retries). |
| `--adb-bin <path>` | `DROIDXRAY_ADB_BIN` | `adb` | Path to the `adb` executable. |
| `-h`, `--help` | — | — | Print usage information and exit. |
| `-v`, `--version` | — | — | Print bridge version and exit. |

## Requirements

- **Node.js**: `>= 22.12.0` (zero runtime npm dependencies)
- **Android Platform Tools**: `adb` on `PATH` (or via `--adb-bin`) unless `--no-adb` or a non-loopback LAN `--url` is used
- **Android App**: Debug build (`Android 6.0+` / `API 23+`, `Kotlin 2.0+`) embedding `debugImplementation("io.github.xuehua-s:droidxray:<version>")`

## License

[Apache-2.0](./LICENSE)
