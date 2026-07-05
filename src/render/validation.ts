import type { MathCommentsConfig } from "../config.js";
import { commandExists, run } from "../util/exec.js";
import { mathFontPackages, usepackageNames } from "./mathFonts.js";

export type Severity = "error" | "warning" | "info";

export interface ValidationIssue {
  readonly severity: Severity;
  readonly title: string;
  readonly detail?: string;
  readonly remedy?: string;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

/** True if `kpsewhich` locates the given TeX file (`name.sty` / `name.cls`). */
async function kpsewhich(file: string): Promise<boolean> {
  try {
    const result = await run("kpsewhich", [file], { timeoutMs: 4000 });
    return result.stdout.trim().length > 0;
  } catch {
    return false;
  }
}

/** Parse `gs --version` into [major, minor], or null if unavailable. */
async function ghostscriptVersion(): Promise<readonly [number, number] | null> {
  try {
    const result = await run("gs", ["--version"], { timeoutMs: 4000 });
    const match = /(\d{1,5})\.(\d{1,5})/u.exec(result.stdout.trim());
    return match ? [Number(match[1]), Number(match[2])] : null;
  } catch {
    return null;
  }
}

const PDF_ENGINES = new Set(["pdflatex", "lualatex", "xelatex"]);

/** Probe engine + converter binaries and check engine/format coherence. */
async function checkPipeline(config: MathCommentsConfig, issues: ValidationIssue[]): Promise<void> {
  if (config.engine === "custom") {
    if (config.recipe.length === 0) {
      issues.push({
        severity: "error",
        title: "Custom engine selected but the build recipe is empty",
        remedy: "Add steps to `mathComments.render.recipe`, or change `mathComments.render.engine`.",
      });
      return;
    }
    for (const command of new Set(config.recipe.map((s) => s.command))) {
      if (!(await commandExists(command))) {
        issues.push({ severity: "error", title: `Recipe command \`${command}\` not found on PATH`, ...INSTALL_TEX });
      }
    }
    return;
  }

  if (!(await commandExists(config.engine))) {
    issues.push({ severity: "error", title: `TeX engine \`${config.engine}\` not found on PATH`, ...INSTALL_TEX });
  }

  if (config.format === "png") {
    if (config.engine === "latex") {
      issues.push({
        severity: "error",
        title: "PNG output needs a PDF-producing engine",
        detail: "The `latex` engine produces DVI; PNG is rasterized from a PDF via Ghostscript.",
        remedy: "Set `mathComments.render.engine` to `pdflatex` (or lualatex/xelatex), or use `format: svg`.",
      });
    }
    if (!(await commandExists("gs"))) {
      issues.push({ severity: "error", title: "Ghostscript (`gs`) not found — required for PNG output", ...INSTALL_GS });
    }
    return;
  }

  // SVG output.
  if (!(await commandExists("dvisvgm"))) {
    issues.push({ severity: "error", title: "`dvisvgm` not found — required for SVG output", ...INSTALL_DVISVGM });
  } else if (PDF_ENGINES.has(config.engine)) {
    await checkPdfToSvg(issues);
  }
}

/**
 * A PDF-producing engine + SVG needs dvisvgm's PDF backend: mutool, or
 * Ghostscript older than 10.01 (newer gs dropped the API dvisvgm uses).
 */
async function checkPdfToSvg(issues: ValidationIssue[]): Promise<void> {
  if (await commandExists("mutool")) {
    return;
  }
  const gs = await ghostscriptVersion();
  const tooNew = gs !== null && (gs[0] > 10 || (gs[0] === 10 && gs[1] >= 1));
  if (gs === null || tooNew) {
    issues.push({
      severity: "warning",
      title: "PDF→SVG conversion may fail with this engine",
      detail:
        gs === null
          ? "dvisvgm needs `mutool` or Ghostscript to convert PDF to SVG, and neither was usable."
          : `dvisvgm's PDF backend needs Ghostscript < 10.01 or mutool; you have Ghostscript ${gs[0]}.${gs[1]}.`,
      remedy:
        "Switch `mathComments.render.engine` to `latex` (DVI→SVG, no Ghostscript needed), install `mutool` (mupdf-tools), or use `format: png`.",
    });
  }
}

/** Check that the LaTeX packages the render depends on are installed. */
async function checkPackages(config: MathCommentsConfig, issues: ValidationIssue[]): Promise<void> {
  if (!(await commandExists("kpsewhich"))) {
    issues.push({
      severity: "info",
      title: "Cannot verify LaTeX packages (`kpsewhich` not found)",
      detail: "Package availability could not be checked; a full TeX distribution provides `kpsewhich`.",
    });
    return;
  }

  if (!(await kpsewhich("standalone.cls"))) {
    issues.push({
      severity: "error",
      title: "LaTeX class `standalone` is not installed",
      remedy: "Install the `standalone` package (TeX Live: `tlmgr install standalone`).",
    });
  }
  if (config.documentClassOptions.includes("varwidth") && !(await kpsewhich("varwidth.sty"))) {
    issues.push({
      severity: "warning",
      title: "`varwidth` is not installed (used by the default class options)",
      remedy: "Install `varwidth` (`tlmgr install varwidth`) or remove `varwidth` from `mathComments.render.documentClassOptions`.",
    });
  }

  const required = new Set<string>([
    "xcolor",
    ...config.packages,
    ...mathFontPackages(config.mathFont),
    ...usepackageNames(config.preamble),
  ]);
  const probed = await Promise.all([...required].map(async (p) => ((await kpsewhich(`${p}.sty`)) ? "" : p)));
  const missing = probed.filter((p) => p.length > 0);

  for (const pkg of missing) {
    issues.push({
      severity: "warning",
      title: `LaTeX package \`${pkg}\` not found`,
      detail: "Snippets that use it will fail to compile.",
      remedy: `Install it (TeX Live: \`tlmgr install ${pkg}\`; MiKTeX installs on demand) or remove it from your configuration.`,
    });
  }
}

const INSTALL_TEX = {
  remedy: "Install a TeX distribution (TeX Live / MacTeX / MiKTeX) and ensure it is on your PATH. See the README.",
} as const;
const INSTALL_GS = { remedy: "Install Ghostscript. See the README for platform instructions." } as const;
const INSTALL_DVISVGM = {
  remedy: "Install `dvisvgm` (bundled with most TeX distributions; or your package manager). See the README.",
} as const;

/**
 * Validate that the effective configuration matches what is installed locally:
 * engine/converter binaries, engine↔format coherence, and LaTeX packages.
 */
export async function validateConfig(config: MathCommentsConfig): Promise<ValidationReport> {
  const issues: ValidationIssue[] = [];
  await checkPipeline(config, issues);
  await checkPackages(config, issues);
  return { ok: !issues.some((i) => i.severity === "error"), issues };
}

/** Render a report as plain text for the output channel. */
export function formatReport(report: ValidationReport): string {
  if (report.issues.length === 0) {
    return "Configuration OK — all required tools and packages are available.";
  }
  const icon: Record<Severity, string> = { error: "✖ ERROR", warning: "⚠ WARN", info: "ℹ INFO" };
  return report.issues
    .map((issue) => {
      const lines = [`${icon[issue.severity]}: ${issue.title}`];
      if (issue.detail) {
        lines.push(`    ${issue.detail}`);
      }
      if (issue.remedy) {
        lines.push(`    → ${issue.remedy}`);
      }
      return lines.join("\n");
    })
    .join("\n\n");
}
