import type { MathCommentsConfig } from "../config.js";
import { mathFontPreamble } from "./mathFonts.js";

export interface RenderRequest {
  readonly tex: string;
  readonly display: boolean;
  /** Six-digit hex (no leading `#`) for glyph color. */
  readonly colorHex: string;
}

/** Packages always loaded regardless of user config (color support). */
const BASE_PACKAGES = ["xcolor"];

function wrapMath(tex: string, display: boolean): string {
  return display ? `\\[\n${tex}\n\\]` : `\\(${tex}\\)`;
}

/**
 * Assemble the standalone LaTeX document for a single snippet. The `standalone`
 * class crops the output tightly to the math content.
 */
export function buildTexDocument(request: RenderRequest, config: MathCommentsConfig): string {
  const packages = [...BASE_PACKAGES, ...config.packages];
  const usepackages = packages.map((p) => `\\usepackage{${p}}`).join("\n");
  // Math font is loaded after the math packages (amsmath/amssymb) it overrides.
  const fontPreamble = mathFontPreamble(config.mathFont).join("\n");
  const preamble = config.preamble.join("\n");
  const color = request.colorHex.replace(/^#/u, "").toUpperCase();
  return [
    `\\documentclass[${config.documentClassOptions}]{standalone}`,
    usepackages,
    fontPreamble,
    preamble,
    `\\definecolor{mcfg}{HTML}{${color}}`,
    String.raw`\begin{document}`,
    String.raw`\color{mcfg}%`,
    wrapMath(request.tex, request.display),
    String.raw`\end{document}`,
    "",
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}
