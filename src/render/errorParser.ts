export interface ParsedTexError {
  readonly summary: string;
  readonly detail: string;
  readonly hint?: string;
}

const MISSING_FILE = /! LaTeX Error: File `([^']+)' not found/u;
const UNDEFINED_CS = /! Undefined control sequence/u;
const MISSING_PACKAGE = /^! Package (\w+) Error: (.+)$/mu;

/**
 * Extract a human-readable error from a LaTeX `.log`. Surfaces the first `!`
 * error block and, where recognizable, an actionable hint (missing package,
 * undefined macro) pointing the user at the relevant setting.
 */
export function parseTexLog(log: string): ParsedTexError {
  const lines = log.split(/\r?\n/u);
  const bangIndex = lines.findIndex((l) => l.startsWith("!"));
  const block = bangIndex === -1 ? [] : lines.slice(bangIndex, bangIndex + 6).filter((l) => l.length > 0);
  const summary = bangIndex === -1 ? "LaTeX compilation failed" : (lines[bangIndex] ?? "").replace(/^!\s*/u, "");
  const detail = block.join("\n") || log.slice(-800);

  let hint: string | undefined;
  const missingFile = MISSING_FILE.exec(log);
  if (missingFile) {
    const file = missingFile[1] ?? "";
    const pkg = file.replace(/\.sty$/u, "");
    hint = `Package \`${pkg}\` is not installed in your TeX distribution. Install it (e.g. via tlmgr) or remove it from \`mathComments.render.packages\`.`;
  } else if (MISSING_PACKAGE.test(log)) {
    hint = "A loaded package raised an error — check `mathComments.render.packages` and `mathComments.render.preamble`.";
  } else if (UNDEFINED_CS.test(log)) {
    hint = "Undefined command. Add the package that defines it to `mathComments.render.packages`, or define it in `mathComments.render.preamble`.";
  }

  return hint === undefined ? { summary, detail } : { summary, detail, hint };
}
