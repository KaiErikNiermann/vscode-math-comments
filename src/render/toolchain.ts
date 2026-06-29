import type { Engine, MathCommentsConfig, RenderFormat } from "../config.js";
import { commandExists } from "../util/exec.js";

export interface ToolchainStatus {
  readonly ok: boolean;
  readonly missing: readonly string[];
  readonly checked: readonly string[];
}

function engineCommand(engine: Engine): string | undefined {
  switch (engine) {
    case "pdflatex":
    case "lualatex":
    case "xelatex":
    case "latex": {
      return engine;
    }
    case "custom": {
      return undefined;
    }
  }
}

/** The converter binaries a given output format needs beyond the engine. */
function converters(format: RenderFormat): string[] {
  // SVG via dvisvgm; PNG rasterized via Ghostscript.
  return format === "svg" ? ["dvisvgm"] : ["gs"];
}

/**
 * Probe that the binaries the current configuration depends on are present.
 * For a custom recipe we probe the commands named in the recipe steps.
 */
export async function checkToolchain(config: MathCommentsConfig): Promise<ToolchainStatus> {
  const commands = new Set<string>();
  if (config.engine === "custom") {
    for (const step of config.recipe) {
      commands.add(step.command);
    }
  } else {
    const engine = engineCommand(config.engine);
    if (engine) {
      commands.add(engine);
    }
    for (const c of converters(config.format)) {
      commands.add(c);
    }
  }
  const checked = [...commands];
  const results = await Promise.all(checked.map(async (c) => [c, await commandExists(c)] as const));
  const missing = results.filter(([, ok]) => !ok).map(([c]) => c);
  return { ok: missing.length === 0, missing, checked };
}
