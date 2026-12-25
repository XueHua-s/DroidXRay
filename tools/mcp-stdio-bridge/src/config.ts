export const DEFAULT_MCP_URL = "http://127.0.0.1:18080/mcp";
export const DEFAULT_RETRY_WINDOW_MS = 8_000;
export const DEFAULT_ADB_BIN = "adb";
export const BRIDGE_VERSION = "0.1.3";

export interface BridgeConfig {
  url: string;
  port: number;
  token?: string;
  noAdb: boolean;
  adbEnabled: boolean;
  adbBin: string;
  serial?: string;
  retryWindowMs: number;
  showHelp: boolean;
  showVersion: boolean;
}

export const HELP_TEXT = `droidxray-bridge v${BRIDGE_VERSION}

Forward newline-delimited MCP JSON-RPC messages over stdio to a DroidXRay
Streamable HTTP endpoint (POST/DELETE /mcp) with automatic adb port-forwarding
and transparent session recovery across Android process restarts.

Usage:
  droidxray-bridge [options]

Options:
  --url <url>               DroidXRay HTTP endpoint (default: ${DEFAULT_MCP_URL}, env: DROIDXRAY_URL)
  --token <token>           Optional LAN Bearer token (env: DROIDXRAY_TOKEN)
  --no-adb                  Disable automatic adb forward on loopback targets (env: DROIDXRAY_NO_ADB=1)
  --serial <serial>         Android device serial passed to adb -s (env: ANDROID_SERIAL)
  --retry-window-ms <ms>    Reconnect retry window in ms, 0 disables retries (default: ${DEFAULT_RETRY_WINDOW_MS}, env: DROIDXRAY_RETRY_WINDOW_MS)
  --adb-bin <path>          Path to adb binary (default: ${DEFAULT_ADB_BIN}, env: DROIDXRAY_ADB_BIN)
  -h, --help                Show this help text and exit
  -v, --version             Show version and exit
`;

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "127.0.0.1" ||
    normalized === "localhost" ||
    normalized === "::1" ||
    normalized === "[::1]"
  );
}

function parseBoolEnv(raw: string | undefined): boolean {
  if (!raw) {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

function parseRetryWindowMs(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid --retry-window-ms value: ${raw}`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid --retry-window-ms value: ${raw}`);
  }
  return value;
}

function takeValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("-")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

/**
 * Resolves bridge configuration with precedence `CLI flags > environment variables > defaults`.
 * Automatic `adb forward` is enabled only for loopback hosts unless explicitly disabled via `--no-adb`.
 */
export function parseCliArgs(
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): BridgeConfig {
  let url = env.DROIDXRAY_URL?.trim() || DEFAULT_MCP_URL;
  let token = env.DROIDXRAY_TOKEN?.trim() || undefined;
  let noAdb = parseBoolEnv(env.DROIDXRAY_NO_ADB);
  let serial = env.ANDROID_SERIAL?.trim() || undefined;
  let adbBin = env.DROIDXRAY_ADB_BIN?.trim() || DEFAULT_ADB_BIN;
  let retryWindowMs =
    env.DROIDXRAY_RETRY_WINDOW_MS !== undefined && env.DROIDXRAY_RETRY_WINDOW_MS.trim().length > 0
      ? parseRetryWindowMs(env.DROIDXRAY_RETRY_WINDOW_MS)
      : DEFAULT_RETRY_WINDOW_MS;
  let showHelp = false;
  let showVersion = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) {
      continue;
    }

    if (arg === "-h" || arg === "--help") {
      showHelp = true;
    } else if (arg === "-v" || arg === "--version") {
      showVersion = true;
    } else if (arg === "--no-adb") {
      noAdb = true;
    } else if (arg === "--url") {
      url = takeValue(argv, i, "--url");
      i++;
    } else if (arg.startsWith("--url=")) {
      url = arg.slice("--url=".length);
    } else if (arg === "--token") {
      token = takeValue(argv, i, "--token");
      i++;
    } else if (arg.startsWith("--token=")) {
      token = arg.slice("--token=".length) || undefined;
    } else if (arg === "--serial") {
      serial = takeValue(argv, i, "--serial");
      i++;
    } else if (arg.startsWith("--serial=")) {
      serial = arg.slice("--serial=".length).trim() || undefined;
    } else if (arg === "--retry-window-ms") {
      retryWindowMs = parseRetryWindowMs(takeValue(argv, i, "--retry-window-ms"));
      i++;
    } else if (arg.startsWith("--retry-window-ms=")) {
      retryWindowMs = parseRetryWindowMs(arg.slice("--retry-window-ms=".length));
    } else if (arg === "--adb-bin") {
      adbBin = takeValue(argv, i, "--adb-bin").trim();
      i++;
    } else if (arg.startsWith("--adb-bin=")) {
      adbBin = arg.slice("--adb-bin=".length).trim();
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (adbBin.length === 0) {
    throw new Error("Invalid --adb-bin value: must not be empty");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Invalid --url value: ${url}`);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol: ${parsedUrl.protocol}`);
  }

  const port = parsedUrl.port
    ? Number.parseInt(parsedUrl.port, 10)
    : parsedUrl.protocol === "https:"
      ? 443
      : 80;
  const adbEnabled = !noAdb && isLoopbackHost(parsedUrl.hostname);

  return {
    url: parsedUrl.toString(),
    port,
    ...(token ? { token } : {}),
    noAdb,
    adbEnabled,
    adbBin,
    ...(serial ? { serial } : {}),
    retryWindowMs,
    showHelp,
    showVersion,
  };
}
