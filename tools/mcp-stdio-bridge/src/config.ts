export const DEFAULT_MCP_URL = "http://127.0.0.1:18080/mcp";
export const BRIDGE_VERSION = "0.1.0";

export interface BridgeConfig {
  url: string;
  token?: string;
  showHelp: boolean;
  showVersion: boolean;
}

export const HELP_TEXT = `droidmcp-bridge v${BRIDGE_VERSION}

Forward newline-delimited MCP JSON-RPC messages over stdio to a DroidMCP
Streamable HTTP endpoint (POST/DELETE /mcp).

Usage:
  droidmcp-bridge [--url <endpoint>] [--token <bearer-token>]

Options:
  --url <url>      DroidMCP HTTP endpoint (default: ${DEFAULT_MCP_URL}, env: DROIDMCP_URL)
  --token <token>  Optional LAN Bearer token (env: DROIDMCP_TOKEN)
  -h, --help       Show this help text and exit
  -v, --version    Show version and exit
`;

function takeValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("-")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

export function parseCliArgs(
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): BridgeConfig {
  let url = env.DROIDMCP_URL?.trim() || DEFAULT_MCP_URL;
  let token = env.DROIDMCP_TOKEN?.trim() || undefined;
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
    } else if (arg === "--url") {
      url = takeValue(argv, i, "--url");
      i++;
    } else if (arg.startsWith("--url=")) {
      url = arg.slice("--url=".length);
    } else if (arg === "--token") {
      token = takeValue(argv, i, "--token");
      i++;
    } else if (arg.startsWith("--token=")) {
      token = arg.slice("--token=".length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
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

  return {
    url: parsedUrl.toString(),
    ...(token ? { token } : {}),
    showHelp,
    showVersion,
  };
}
