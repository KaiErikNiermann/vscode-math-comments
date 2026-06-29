import * as vscode from "vscode";

export type RenderFormat = "svg" | "png";
export type Engine = "pdflatex" | "lualatex" | "xelatex" | "latex" | "custom";

export interface RecipeStep {
  readonly command: string;
  readonly args: readonly string[];
}

/** User-supplied comment delimiter overrides for a single language. */
export interface CommentDelimiterOverride {
  readonly line?: readonly string[];
  readonly block?: readonly (readonly [string, string])[];
  readonly strings?: readonly string[];
}

export interface MathCommentsConfig {
  readonly enable: boolean;
  readonly languages: readonly string[];
  readonly enableForAllLanguages: boolean;
  readonly commentDelimiters: Readonly<Record<string, CommentDelimiterOverride>>;
  readonly engine: Engine;
  readonly recipe: readonly RecipeStep[];
  readonly packages: readonly string[];
  readonly mathFont: string;
  readonly preamble: readonly string[];
  readonly documentClassOptions: string;
  readonly foreground: string;
  readonly scale: number;
  readonly format: RenderFormat;
  readonly timeoutMs: number;
  readonly cacheEnabled: boolean;
  readonly cacheDirectory: string;
}

const SECTION = "mathComments";

function readRecipe(raw: unknown): readonly RecipeStep[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const steps: RecipeStep[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && typeof (item as { command?: unknown }).command === "string") {
      const command = (item as { command: string }).command;
      const argsRaw = (item as { args?: unknown }).args;
      const args = Array.isArray(argsRaw) ? argsRaw.filter((a): a is string => typeof a === "string") : [];
      steps.push({ command, args });
    }
  }
  return steps;
}

export function readConfig(): MathCommentsConfig {
  const cfg = vscode.workspace.getConfiguration(SECTION);
  return {
    enable: cfg.get<boolean>("enable", true),
    languages: cfg.get<readonly string[]>("languages", []),
    enableForAllLanguages: cfg.get<boolean>("enableForAllLanguages", false),
    commentDelimiters: cfg.get<Record<string, CommentDelimiterOverride>>("commentDelimiters", {}),
    engine: cfg.get<Engine>("render.engine", "latex"),
    recipe: readRecipe(cfg.get<unknown>("render.recipe", [])),
    packages: cfg.get<readonly string[]>("render.packages", []),
    mathFont: cfg.get<string>("render.mathFont", "default"),
    preamble: cfg.get<readonly string[]>("render.preamble", []),
    documentClassOptions: cfg.get<string>("render.documentClassOptions", "border=2pt,varwidth"),
    foreground: cfg.get<string>("render.foreground", "auto"),
    scale: cfg.get<number>("render.scale", 1.6),
    format: cfg.get<RenderFormat>("render.format", "svg"),
    timeoutMs: cfg.get<number>("render.timeoutMs", 8000),
    cacheEnabled: cfg.get<boolean>("cache.enabled", true),
    cacheDirectory: cfg.get<string>("cache.directory", ""),
  };
}

/** True when a configuration change touches this extension's settings. */
export function affectsConfig(event: vscode.ConfigurationChangeEvent): boolean {
  return event.affectsConfiguration(SECTION);
}
