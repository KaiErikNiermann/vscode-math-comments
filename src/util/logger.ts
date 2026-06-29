import * as vscode from "vscode";

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return `: ${err.message}\n${err.stack ?? ""}`;
  }
  if (err === undefined || err === null) {
    return "";
  }
  return `: ${String(err)}`;
}

/**
 * Thin wrapper around a VS Code OutputChannel. Diagnostics for the render
 * pipeline go here so failures are inspectable without a debugger attached.
 */
class Logger {
  private channel: vscode.OutputChannel | undefined;

  init(channel: vscode.OutputChannel): void {
    this.channel = channel;
  }

  private write(level: string, message: string): void {
    const stamp = new Date().toISOString();
    this.channel?.appendLine(`[${stamp}] [${level}] ${message}`);
  }

  info(message: string): void {
    this.write("info", message);
  }

  warn(message: string): void {
    this.write("warn", message);
  }

  error(message: string, err?: unknown): void {
    this.write("error", `${message}${formatError(err)}`);
  }

  show(): void {
    this.channel?.show(true);
  }
}

export const logger = new Logger();
