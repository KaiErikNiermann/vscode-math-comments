import { promises as fs } from "node:fs";
import * as os from "node:os";
import path from "node:path";
import type { MathCommentsConfig, RenderFormat } from "../config.js";
import { logger } from "../util/logger.js";
import { run } from "../util/exec.js";
import { RenderCache, renderKey } from "./cache.js";
import { parseTexLog } from "./errorParser.js";
import { JOBNAME, placeholdersFor, resolveRecipe, substituteStep } from "./recipe.js";
import { buildTexDocument, type RenderRequest } from "./texDocument.js";
import type { RenderOutcome } from "./types.js";

const MIME: Record<RenderFormat, string> = {
  svg: "image/svg+xml",
  png: "image/png",
};

export class LatexRenderer {
  private inflight = new Map<string, Promise<RenderOutcome>>();

  constructor(
    private config: MathCommentsConfig,
    private readonly cache: RenderCache,
  ) {}

  update(config: MathCommentsConfig): void {
    this.config = config;
    this.inflight.clear();
  }

  private keyFor(request: RenderRequest): string {
    const c = this.config;
    return renderKey([
      c.engine,
      JSON.stringify(c.recipe),
      c.packages.join(","),
      c.mathFont,
      c.preamble.join("\n"),
      c.documentClassOptions,
      String(c.scale),
      c.format,
      request.colorHex,
      String(request.display),
      request.tex,
    ]);
  }

  async render(request: RenderRequest, signal: AbortSignal): Promise<RenderOutcome> {
    const key = this.keyFor(request);
    const format = this.config.format;

    const cached = await this.cache.get(key, format);
    if (cached) {
      return { kind: "ok", dataUri: this.toDataUri(cached, format), format };
    }

    const existing = this.inflight.get(key);
    if (existing) {
      return existing;
    }

    const job = this.compile(request, key, signal).finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  private toDataUri(bytes: Buffer, format: RenderFormat): string {
    return `data:${MIME[format]};base64,${bytes.toString("base64")}`;
  }

  private async compile(request: RenderRequest, key: string, signal: AbortSignal): Promise<RenderOutcome> {
    const format = this.config.format;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mathcomments-"));
    try {
      const source = buildTexDocument(request, this.config);
      await fs.writeFile(path.join(dir, `${JOBNAME}.tex`), source, "utf8");

      const placeholders = placeholdersFor(dir, format);
      const steps = resolveRecipe(this.config).map((s) => substituteStep(s, placeholders));

      for (const step of steps) {
        if (signal.aborted) {
          return { kind: "cancelled" };
        }
        try {
          const result = await run(step.command, step.args, {
            cwd: dir,
            timeoutMs: this.config.timeoutMs,
            signal,
          });
          if (result.code !== 0) {
            return await this.failure(dir, step.command, result.stderr);
          }
        } catch (error) {
          if (signal.aborted) {
            return { kind: "cancelled" };
          }
          if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return { kind: "toolMissing", missing: [step.command] };
          }
          throw error;
        }
      }

      const outPath = path.join(dir, `${JOBNAME}.${format}`);
      const bytes = await fs.readFile(outPath);
      await this.cache.set(key, format, bytes);
      return { kind: "ok", dataUri: this.toDataUri(bytes, format), format };
    } catch (error) {
      logger.error("Render failed", error);
      return {
        kind: "error",
        error: { summary: "Rendering failed", detail: error instanceof Error ? error.message : String(error) },
      };
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /**
   * Turn a non-zero exit into a parsed error. A genuine TeX error (a `!` line
   * in the log) is parsed for an actionable hint; otherwise the failure came
   * from a converter step (dvisvgm/gs) and its stderr is surfaced directly.
   */
  private async failure(dir: string, command: string, stderr: string): Promise<RenderOutcome> {
    let log = "";
    try {
      log = await fs.readFile(path.join(dir, `${JOBNAME}.log`), "utf8");
    } catch {
      log = "";
    }
    if (/^!/mu.test(log)) {
      const parsed = parseTexLog(log);
      logger.warn(`Step \`${command}\` failed: ${parsed.summary}`);
      return { kind: "error", error: parsed };
    }
    const detail = (stderr || log).slice(-1200).trim();
    logger.warn(`Step \`${command}\` failed: ${detail.split("\n")[0] ?? "unknown error"}`);
    return {
      kind: "error",
      error: { summary: `\`${command}\` failed`, detail: detail || "No output captured." },
    };
  }
}
