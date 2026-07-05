import type { CommentDelimiterOverride } from "../config.js";

/**
 * Comment syntax for a language: line-comment starters, block-comment pairs,
 * and the string delimiters to skip over so comment tokens inside string
 * literals are not mistaken for real comments.
 */
export interface CommentSyntax {
  readonly line: readonly string[];
  readonly block: readonly (readonly [string, string])[];
  readonly strings: readonly string[];
  /**
   * Block-open tokens that are actually *escaped string literals* (e.g. Python
   * docstrings `"""`/`'''`). Inside these, a backslash must be written doubled
   * to satisfy the host language, so `\\` in the source is un-escaped to `\`
   * before rendering. Real comments are never listed here.
   */
  readonly escapedStringOpens?: readonly string[];
  /**
   * Prefix letters that make an escaped-string literal *raw* (backslashes are
   * literal, no un-escaping). For Python: `r`/`R` (also in `rb`, `fr`, …).
   */
  readonly rawPrefixChars?: readonly string[];
}

const C_LIKE: CommentSyntax = {
  line: ["//"],
  block: [["/*", "*/"]],
  strings: ['"', "'"],
};

const HASH: CommentSyntax = {
  line: ["#"],
  block: [],
  strings: ['"', "'"],
};

const PY: CommentSyntax = {
  line: ["#"],
  // Triple-quoted strings double as docstrings; treat them as comment regions.
  block: [['"""', '"""'], ["'''", "'''"]],
  strings: ['"', "'"],
  // Docstrings are escaped string literals: `\\cdot` in source means `\cdot`.
  escapedStringOpens: ['"""', "'''"],
  rawPrefixChars: ["r", "R"],
};

/**
 * Built-in comment syntax keyed by VS Code language id. Deliberately data, not
 * logic — extend via the `mathComments.commentDelimiters` setting rather than
 * editing here. A tree-sitter backed extractor is a future robustness upgrade.
 */
const TABLE: Readonly<Record<string, CommentSyntax>> = {
  javascript: C_LIKE,
  javascriptreact: C_LIKE,
  typescript: C_LIKE,
  typescriptreact: C_LIKE,
  c: C_LIKE,
  cpp: C_LIKE,
  csharp: C_LIKE,
  java: C_LIKE,
  go: { line: ["//"], block: [["/*", "*/"]], strings: ['"', "'", "`"] },
  rust: C_LIKE,
  php: { line: ["//", "#"], block: [["/*", "*/"]], strings: ['"', "'"] },
  swift: C_LIKE,
  kotlin: C_LIKE,
  scala: C_LIKE,
  dart: C_LIKE,
  "objective-c": C_LIKE,
  "objective-cpp": C_LIKE,
  fsharp: { line: ["//"], block: [["(*", "*)"]], strings: ['"'] },
  groovy: C_LIKE,
  python: PY,
  ruby: { line: ["#"], block: [["=begin", "=end"]], strings: ['"', "'"] },
  perl: HASH,
  r: HASH,
  julia: { line: ["#"], block: [["#=", "=#"]], strings: ['"'] },
  shellscript: HASH,
  yaml: HASH,
  toml: HASH,
  lua: { line: ["--"], block: [["--[[", "]]"]], strings: ['"', "'"] },
  haskell: { line: ["--"], block: [["{-", "-}"]], strings: ['"'] },
};

const FALLBACK: CommentSyntax = {
  line: ["//", "#"],
  block: [["/*", "*/"]],
  strings: ['"', "'"],
};

function mergeOverride(base: CommentSyntax, override: CommentDelimiterOverride): CommentSyntax {
  // Preserve escape metadata from the base; overrides only touch delimiters.
  return {
    ...base,
    line: override.line ?? base.line,
    block: override.block ?? base.block,
    strings: override.strings ?? base.strings,
  };
}

/**
 * Resolve the comment syntax for a language id, applying any user override.
 * Unknown languages get a permissive fallback so `enableForAllLanguages` works.
 */
export function getCommentSyntax(
  languageId: string,
  overrides: Readonly<Record<string, CommentDelimiterOverride>>,
): CommentSyntax {
  const base = TABLE[languageId] ?? FALLBACK;
  const override = overrides[languageId];
  return override ? mergeOverride(base, override) : base;
}
