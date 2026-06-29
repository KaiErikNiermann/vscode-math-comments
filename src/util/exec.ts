import { execFile } from "node:child_process";

export interface ExecResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export interface ExecOptions {
  readonly cwd?: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

/**
 * Run a command without a shell (no injection surface) and resolve with its
 * captured output. A non-zero exit code resolves rather than rejects — callers
 * inspect `code` and the LaTeX log to surface meaningful errors.
 */
export function run(command: string, args: readonly string[], options: ExecOptions = {}): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      command,
      [...args],
      {
        cwd: options.cwd,
        timeout: options.timeoutMs ?? 0,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
        ...(options.signal ? { signal: options.signal } : {}),
      },
      (error, stdout, stderr) => {
        if (error && (error as NodeJS.ErrnoException).code === "ENOENT") {
          reject(error);
          return;
        }
        const timedOut = Boolean(error && (error as { killed?: boolean }).killed);
        const code = typeof (error as { code?: unknown } | null)?.code === "number" ? (error as { code: number }).code : 0;
        resolve({ code, stdout: stdout.toString(), stderr: stderr.toString(), timedOut });
      },
    );
    child.on("error", reject);
  });
}

/** Resolve true if a command is invokable (used for toolchain probing). */
export async function commandExists(command: string): Promise<boolean> {
  try {
    await run(command, ["--version"], { timeoutMs: 4000 });
    return true;
  } catch {
    return false;
  }
}
