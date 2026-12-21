import { McpStdioBridge } from "./bridge";
import { BRIDGE_VERSION, HELP_TEXT, parseCliArgs } from "./config";

async function main(): Promise<void> {
  const config = parseCliArgs(process.argv.slice(2));

  if (config.showHelp) {
    process.stdout.write(HELP_TEXT);
    return;
  }

  if (config.showVersion) {
    process.stdout.write(`${BRIDGE_VERSION}\n`);
    return;
  }

  const bridge = new McpStdioBridge(config);

  const handleSignal = (): void => {
    void bridge.closeSession().finally(() => {
      process.exit(0);
    });
  };

  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);

  await bridge.run();
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[droidxray-bridge] fatal: ${message}\n`);
  process.exit(1);
});
