import type { Engine, MathCommentsConfig, RecipeStep, RenderFormat } from "../config.js";

export const JOBNAME = "snippet";

export interface RecipePlaceholders {
  readonly dir: string;
  readonly jobname: string;
  readonly tex: string;
  readonly pdf: string;
  readonly dvi: string;
  /** The final output file the recipe is expected to produce. */
  readonly out: string;
}

export function placeholdersFor(dir: string, format: RenderFormat): RecipePlaceholders {
  return {
    dir,
    jobname: JOBNAME,
    tex: `${JOBNAME}.tex`,
    pdf: `${JOBNAME}.pdf`,
    dvi: `${JOBNAME}.dvi`,
    out: `${JOBNAME}.${format}`,
  };
}

const ENGINE_COMMON = ["-interaction=nonstopmode", "-halt-on-error", "-no-shell-escape"];

function engineProducesDvi(engine: Engine): boolean {
  return engine === "latex";
}

/** Ghostscript DPI derived from the user's scale factor. */
function dpiForScale(scale: number): number {
  return Math.max(72, Math.round(120 * scale));
}

/**
 * Derive the built-in recipe for a non-custom engine. PDF engines convert the
 * PDF; the DVI engine (`latex`) converts the DVI directly (no Ghostscript).
 */
function builtinRecipe(config: MathCommentsConfig): RecipeStep[] {
  const engine = config.engine;
  const source = engineProducesDvi(engine) ? "${dvi}" : "${pdf}";
  const steps: RecipeStep[] = [{ command: engine, args: [...ENGINE_COMMON, "${tex}"] }];

  if (config.format === "svg") {
    const args = ["--no-fonts", `--zoom=${config.scale}`, "--output=${out}"];
    if (!engineProducesDvi(engine)) {
      args.unshift("--pdf");
    }
    args.push(source);
    steps.push({ command: "dvisvgm", args });
  } else {
    // PNG via Ghostscript needs a PDF; the DVI engine is unsupported for PNG.
    const dpi = dpiForScale(config.scale);
    steps.push({
      command: "gs",
      args: [
        "-q",
        "-dNOSAFER",
        "-dBATCH",
        "-dNOPAUSE",
        "-sDEVICE=pngalpha",
        `-r${dpi}`,
        "-dGraphicsAlphaBits=4",
        "-dTextAlphaBits=4",
        "-sOutputFile=${out}",
        "${pdf}",
      ],
    });
  }
  return steps;
}

export function resolveRecipe(config: MathCommentsConfig): RecipeStep[] {
  if (config.engine === "custom") {
    return [...config.recipe];
  }
  return builtinRecipe(config);
}

const PLACEHOLDER = /\$\{(dir|jobname|tex|pdf|dvi|out)\}/gu;

export function substitute(value: string, p: RecipePlaceholders): string {
  return value.replace(PLACEHOLDER, (_match, key: keyof RecipePlaceholders) => p[key]);
}

export function substituteStep(step: RecipeStep, p: RecipePlaceholders): RecipeStep {
  return {
    command: substitute(step.command, p),
    args: step.args.map((a) => substitute(a, p)),
  };
}
