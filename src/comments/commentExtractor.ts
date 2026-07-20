import type { CommentSyntax } from "./languageComments.js";

/**
 * A contiguous run of comment content within a document, expressed as absolute
 * character offsets into the original text. `start`/`end` bound the content
 * *between* the comment delimiters (delimiters excluded).
 */
/** How backslashes in a region's text should be interpreted before rendering. */
export type EscapePolicy = "none" | "backslash";

export interface CommentRegion {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /**
   * `backslash` for escaped string literals (Python docstrings), where source
   * `\\` means a single `\`; `none` for real comments, where backslashes are
   * already literal (and `\\` is a genuine LaTeX line break).
   */
  readonly escape: EscapePolicy;
}

interface Match {
  readonly kind: "line" | "block" | "string";
  readonly length: number;
  readonly close?: string;
  readonly quote?: string;
  readonly token?: string;
  readonly open?: string;
}

/** Longest-match the comment/string token starting at `i`, or null for code. */
function matchAt(text: string, i: number, syntax: CommentSyntax): Match | null {
  let best: Match | null = null;
  const consider = (candidate: Match): void => {
    if (!best || candidate.length > best.length) {
      best = candidate;
    }
  };
  for (const [open, close] of syntax.block) {
    if (open.length > 0 && text.startsWith(open, i)) {
      consider({ kind: "block", length: open.length, close, open });
    }
  }
  for (const token of syntax.line) {
    if (token.length > 0 && text.startsWith(token, i)) {
      consider({ kind: "line", length: token.length, token });
    }
  }
  for (const quote of syntax.strings) {
    if (quote.length > 0 && text.startsWith(quote, i)) {
      consider({ kind: "string", length: quote.length, quote });
    }
  }
  return best;
}

/**
 * From the end of a line comment, extend through immediately following
 * full-line comments using the same token, so a multi-line block written as
 * consecutive `//` lines is treated as one comment region. Returns the offset
 * of the last coalesced line's terminator (newline or EOF).
 */
function coalesceLineComments(text: string, firstEnd: number, token: string): number {
  let end = firstEnd;
  while (end < text.length && text[end] === "\n") {
    let p = end + 1;
    while (p < text.length && (text[p] === " " || text[p] === "\t")) {
      p += 1;
    }
    if (!text.startsWith(token, p)) {
      break;
    }
    let lineEnd = text.indexOf("\n", p);
    if (lineEnd === -1) {
      lineEnd = text.length;
    }
    end = lineEnd;
  }
  return end;
}

const STRING_PREFIX_CHARS = new Set(["r", "R", "b", "B", "f", "F", "u", "U"]);
const IDENT_CHAR = /\w/u;

/**
 * Whether the escaped string opening at `openStart` carries a raw prefix
 * (e.g. `r"""`), which makes backslashes literal. Looks back over up to two
 * string-prefix letters that are not part of a larger identifier.
 */
function hasRawPrefix(text: string, openStart: number, rawChars: readonly string[]): boolean {
  let j = openStart - 1;
  let prefix = "";
  while (j >= 0 && prefix.length < 2) {
    const ch = text[j] ?? "";
    if (!STRING_PREFIX_CHARS.has(ch)) {
      break;
    }
    prefix = ch + prefix;
    j -= 1;
  }
  if (prefix.length === 0) {
    return false;
  }
  const before = text[j];
  if (before !== undefined && IDENT_CHAR.test(before)) {
    return false; // part of a larger identifier, not a string prefix
  }
  return [...prefix].some((c) => rawChars.includes(c));
}

/**
 * Whether an escaped-string opening is in *documentation* position — the first
 * thing on its line, modulo indentation and a string prefix. Real docstrings
 * always are; `_INDEX = """<html>…"""` (an HTML/SQL/JS template blob) is not,
 * and must not be scanned for math.
 */
function isDocstringPosition(text: string, openStart: number): boolean {
  let j = openStart - 1;
  let prefix = 0;
  while (j >= 0 && prefix < 2 && STRING_PREFIX_CHARS.has(text[j] ?? "")) {
    j -= 1;
    prefix += 1;
  }
  while (j >= 0 && (text[j] === " " || text[j] === "\t")) {
    j -= 1;
  }
  return j < 0 || text[j] === "\n";
}

/** Resolve the escape policy for a block region given its opening token. */
function blockEscapePolicy(text: string, openStart: number, open: string, syntax: CommentSyntax): EscapePolicy {
  if (!syntax.escapedStringOpens?.includes(open)) {
    return "none";
  }
  const rawChars = syntax.rawPrefixChars ?? [];
  return hasRawPrefix(text, openStart, rawChars) ? "none" : "backslash";
}

/** Advance past a string literal starting after its opening quote. */
function skipString(text: string, from: number, quote: string): number {
  let i = from;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (text.startsWith(quote, i)) {
      return i + quote.length;
    }
    i += 1;
  }
  return text.length;
}

/**
 * Extract comment regions from source text using a small string-state machine.
 * String literals are skipped so comment tokens inside strings are ignored.
 * Block-comment nesting is not tracked (first close wins) — an acceptable v1
 * limitation for the few languages that allow it (Rust, Swift).
 */
export function extractComments(text: string, syntax: CommentSyntax): CommentRegion[] {
  const regions: CommentRegion[] = [];
  let i = 0;
  while (i < text.length) {
    const match = matchAt(text, i, syntax);
    if (!match) {
      i += 1;
      continue;
    }
    if (match.kind === "string") {
      i = skipString(text, i + match.length, match.quote ?? "");
      continue;
    }
    if (match.kind === "line") {
      const contentStart = i + match.length;
      let firstEnd = text.indexOf("\n", contentStart);
      if (firstEnd === -1) {
        firstEnd = text.length;
      }
      const end = coalesceLineComments(text, firstEnd, match.token ?? "");
      regions.push({ start: contentStart, end, text: text.slice(contentStart, end), escape: "none" });
      i = end;
      continue;
    }
    // block comment
    const open = match.open ?? "";
    const close = match.close ?? "";
    const contentStart = i + match.length;
    const closeAt = close.length > 0 ? text.indexOf(close, contentStart) : -1;
    const contentEnd = closeAt === -1 ? text.length : closeAt;
    const next = closeAt === -1 ? text.length : closeAt + close.length;
    if ((syntax.escapedStringOpens?.includes(open) ?? false) && !isDocstringPosition(text, i)) {
      // A plain multi-line string (HTML/SQL/JS template), not documentation.
      i = next;
      continue;
    }
    const escape = blockEscapePolicy(text, i, open, syntax);
    regions.push({ start: contentStart, end: contentEnd, text: text.slice(contentStart, contentEnd), escape });
    i = next;
  }
  return regions;
}
