/**
 * Curated math-font presets → the preamble line(s) that load them. A value not
 * in this map is treated as a bare package name (`\usepackage{<value>}`), so
 * any single-package math font works without being listed here. Fonts that
 * need options or several packages should be added as presets.
 */
const MATH_FONT_PRESETS: Readonly<Record<string, readonly string[]>> = {
  default: [],
  cm: [],
  computermodern: [],
  eulervm: [String.raw`\usepackage{eulervm}`],
  "eulervm-digits": [String.raw`\usepackage[euler-digits]{eulervm}`],
  mathpazo: [String.raw`\usepackage{mathpazo}`],
  mathptmx: [String.raw`\usepackage{mathptmx}`],
  fourier: [String.raw`\usepackage{fourier}`],
  kpfonts: [String.raw`\usepackage{kpfonts}`],
  lmodern: [String.raw`\usepackage{lmodern}`],
  newtxmath: [String.raw`\usepackage{newtxtext}`, String.raw`\usepackage{newtxmath}`],
  newpxmath: [String.raw`\usepackage{newpxtext}`, String.raw`\usepackage{newpxmath}`],
  libertinus: [String.raw`\usepackage{libertinus}`],
  concrete: [String.raw`\usepackage{ccfonts}`, String.raw`\usepackage{eulervm}`],
};

/**
 * Extract package names from `\usepackage[...]{a,b}` lines without a regex
 * (avoids backtracking risk on user-supplied preamble). Options in `[...]` are
 * skipped by locating the `{...}` group after each `\usepackage`.
 */
export function usepackageNames(lines: readonly string[]): string[] {
  const names: string[] = [];
  for (const line of lines) {
    let idx = line.indexOf(String.raw`\usepackage`);
    while (idx !== -1) {
      const open = line.indexOf("{", idx);
      const close = open === -1 ? -1 : line.indexOf("}", open);
      if (close === -1) {
        break;
      }
      for (const name of line.slice(open + 1, close).split(",")) {
        const trimmed = name.trim();
        if (trimmed.length > 0) {
          names.push(trimmed);
        }
      }
      idx = line.indexOf(String.raw`\usepackage`, close);
    }
  }
  return names;
}

/** Package names required by the configured math font (for validation). */
export function mathFontPackages(value: string): readonly string[] {
  return usepackageNames(mathFontPreamble(value));
}

/** Preamble lines that select the configured math font (empty for default). */
export function mathFontPreamble(value: string): readonly string[] {
  const key = value.trim().toLowerCase();
  if (key === "" || key === "default" || key === "none") {
    return [];
  }
  const preset = MATH_FONT_PRESETS[key];
  if (preset) {
    return preset;
  }
  // Unknown value: treat it as a package name (sanitized to a TeX-safe token).
  const safe = value.trim().replace(/[^\w-]/gu, "");
  return safe.length > 0 ? [`\\usepackage{${safe}}`] : [];
}
