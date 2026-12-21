import { execFile } from "node:child_process";

const DEFAULT_ADB_TIMEOUT_MS = 2_000;
const DEFAULT_ADB_THROTTLE_MS = 500;

export interface AdbForwarderOptions {
  enabled: boolean;
  adbBin: string;
  port: number;
  serial?: string;
  timeoutMs?: number;
  throttleMs?: number;
  logError: (message: string) => void;
}

type ExecOutcome = { ok: true } | { ok: false; detail: string };

/**
 * Manages proactive and reactive `adb forward tcp:<port> tcp:<port>` healing
 * for loopback DroidXRay endpoints without blocking or crashing when adb is
 * unavailable or no Android device is attached.
 */
export class AdbForwarder {
  private readonly enabled: boolean;
  private readonly adbBin: string;
  private readonly port: number;
  private readonly serial?: string;
  private readonly timeoutMs: number;
  private readonly throttleMs: number;
  private readonly logError: (message: string) => void;

  private lastAttemptAt = 0;
  private inFlight: Promise<boolean> | null = null;
  private startupPromise: Promise<boolean> | null = null;
  private pendingStartupWarning: string | null = null;

  constructor(options: AdbForwarderOptions) {
    this.enabled = options.enabled;
    this.adbBin = options.adbBin;
    this.port = options.port;
    this.serial = options.serial;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_ADB_TIMEOUT_MS;
    this.throttleMs = options.throttleMs ?? DEFAULT_ADB_THROTTLE_MS;
    this.logError = options.logError;
  }

  /**
   * Starts proactive port forwarding once on startup. Errors are buffered and
   * only emitted if a subsequent HTTP request actually fails with a transport
   * error, avoiding stderr noise when talking to an already-reachable local server.
   */
  warmStartup(): void {
    if (!this.enabled || this.startupPromise !== null) {
      return;
    }
    this.startupPromise = this.ensureForward("startup");
  }

  async waitForStartup(): Promise<void> {
    if (this.startupPromise !== null) {
      await this.startupPromise;
    }
  }

  /**
   * Marks the HTTP endpoint as reachable: clears any buffered startup adb
   * warning and resets the reactive throttle so a future mid-session crash can
   * re-forward immediately without waiting out an old startup timestamp.
   */
  noteConnectionHealthy(): void {
    this.pendingStartupWarning = null;
    this.lastAttemptAt = 0;
  }

  flushStartupWarning(): void {
    if (this.pendingStartupWarning !== null) {
      const warning = this.pendingStartupWarning;
      this.pendingStartupWarning = null;
      this.logError(warning);
    }
  }

  async ensureForward(reason: "startup" | "retry"): Promise<boolean> {
    if (!this.enabled) {
      return false;
    }

    if (this.inFlight !== null) {
      return this.inFlight;
    }

    const now = Date.now();
    if (this.lastAttemptAt > 0 && now - this.lastAttemptAt < this.throttleMs) {
      return false;
    }
    this.lastAttemptAt = now;

    const run = this.executeForward(reason).finally(() => {
      this.inFlight = null;
    });
    this.inFlight = run;
    return run;
  }

  private async executeForward(reason: "startup" | "retry"): Promise<boolean> {
    const args: string[] = [];
    if (this.serial) {
      args.push("-s", this.serial);
    }
    args.push("forward", `tcp:${this.port}`, `tcp:${this.port}`);

    const outcome = await runExecFile(this.adbBin, args, this.timeoutMs);
    if (outcome.ok) {
      this.pendingStartupWarning = null;
      return true;
    }

    const warning = `adb forward tcp:${this.port} failed (${outcome.detail}); continuing`;
    if (reason === "startup") {
      this.pendingStartupWarning = warning;
    } else {
      this.pendingStartupWarning = null;
      this.logError(warning);
    }
    return false;
  }
}

function runExecFile(
  file: string,
  args: readonly string[],
  timeoutMs: number,
): Promise<ExecOutcome> {
  return new Promise((resolve) => {
    try {
      execFile(file, [...args], { timeout: timeoutMs }, (error, _stdout, stderr) => {
        if (!error) {
          resolve({ ok: true });
          return;
        }
        const stderrText = typeof stderr === "string" ? stderr.trim() : "";
        const detail = stderrText || error.message || String(error);
        resolve({ ok: false, detail });
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      resolve({ ok: false, detail });
    }
  });
}
