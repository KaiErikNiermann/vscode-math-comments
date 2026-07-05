import type { CommentRegion } from "../comments/commentExtractor.js";

/** A matched LaTeX math span, in absolute document character offsets. */
export interface TexSpan {
  /** Offset of the first delimiter character. */
  readonly start: number;
  /** Offset just past the last delimiter character. */
  readonly end: number;
  /** Display (block) vs inline math. */
  readonly display: boolean;
  /** Cleaned inner LaTeX, gutters stripped, ready to wrap in math mode. */
  readonly tex: string;
  /** Raw inner LaTeX as it appears in the source. */
  readonly raw: string;
}

interface Opener {
  readonly close: string;
  readonly display: boolean;
  readonly openLen: number;
  /** Whether the closing delimiter respects backslash escaping (the `$` family). */
  readonly dollar: boolean;
  /** Inline `$`/`\(` math may not span lines; display may. */
  readonly singleLine: boolean;
}

/** Count consecutive backslashes immediately preceding `i`. */
function backslashRunBefore(text: string, i: number): number {
  let n = 0;
  let k = i - 1;
  while (k >= 0 && text[k] === "\\") {
    n += 1;
    k -= 1;
  }
  return n;
}

function isEscaped(text: string, i: number): boolean {
  return backslashRunBefore(text, i) % 2 === 1;
}

/** Identify a math opener starting at `i`, or null. */
function openerAt(text: string, i: number): Opener | null {
  const ch = text[i];
  if (ch === "$") {
    if (isEscaped(text, i)) {
      return null;
    }
    if (text.startsWith("$$", i)) {
      return { close: "$$", display: true, openLen: 2, dollar: true, singleLine: false };
    }
    return { close: "$", display: false, openLen: 1, dollar: true, singleLine: true };
  }
  if (ch === "\\") {
    if (text.startsWith(String.raw`\[`, i)) {
      return { close: String.raw`\]`, display: true, openLen: 2, dollar: false, singleLine: false };
    }
    if (text.startsWith(String.raw`\(`, i)) {
      return { close: String.raw`\)`, display: false, openLen: 2, dollar: false, singleLine: true };
    }
  }
  return null;
}

/** Find the matching close token at/after `from`, respecting `$` escaping. */
function findClose(text: string, from: number, opener: Opener): number {
  let j = from;
  while (j < text.length) {
    const at = text.indexOf(opener.close, j);
    if (at === -1) {
      return -1;
    }
    if (opener.dollar && isEscaped(text, at)) {
      j = at + 1;
      continue;
    }
    // For `$`, ensure we are not actually looking at `$$`.
    if (opener.close === "$" && text.startsWith("$$", at)) {
      j = at + 2;
      continue;
    }
    return at;
  }
  return -1;
}

const GUTTER = /^\s*(?:\/\/+|#+|--+|\*+|;+)[ \t]?/u;

/**
 * Strip per-line comment gutters (`*`, `//`, `#`, `--`) from continuation
 * lines so multi-line math extracted from block/coalesced comments compiles.
 * The first line is left untouched (it already starts after the delimiter).
 */
export function sanitizeSnippet(raw: string): string {
  const lines = raw.split("\n");
  return lines
    .map((line, index) => (index === 0 ? line : line.replace(GUTTER, "")))
    .join("\n")
    .trim();
}

/** Text to scan, with a map from each scanned index back to a source offset. */
interface Decoded {
  readonly text: string;
  /** `map[k]` = offset (within the region) of scanned char `k`; `map[len]` = region length. */
  readonly map: readonly number[];
}

/**
 * Collapse escaped backslashes (`\\` → `\`) as a host-language string literal
 * would, keeping a source-offset map so spans still point at the original text.
 * Pairwise and left-to-right, so `\\\\` → `\\` (a real LaTeX line break the user
 * had to quadruple to satisfy the host language).
 */
function decodeBackslashes(source: string): Decoded {
  const out: string[] = [];
  const map: number[] = [];
  let i = 0;
  while (i < source.length) {
    map.push(i);
    if (source[i] === "\\" && source[i + 1] === "\\") {
      out.push("\\");
      i += 2;
    } else {
      out.push(source[i] ?? "");
      i += 1;
    }
  }
  map.push(source.length);
  return { text: out.join(""), map };
}

function identityDecode(source: string): Decoded {
  const map = Array.from({ length: source.length + 1 }, (_v, k) => k);
  return { text: source, map };
}

/**
 * Find all math spans inside a single comment region. Delimiters pair only
 * within this region, so a stray `$$` here can never match one in another
 * comment. Unmatched openers are skipped, not propagated. For escaped string
 * regions (Python docstrings) source `\\` is un-escaped to `\` before matching.
 */
function scanRegion(region: CommentRegion, out: TexSpan[]): void {
  const decoded = region.escape === "backslash" ? decodeBackslashes(region.text) : identityDecode(region.text);
  const text = decoded.text;
  const map = decoded.map;
  const src = (k: number): number => region.start + (map[k] ?? region.text.length);
  const n = text.length;
  let j = 0;
  while (j < n) {
    const opener = openerAt(text, j);
    if (!opener) {
      j += 1;
      continue;
    }
    const innerStart = j + opener.openLen;
    const closeAt = findClose(text, innerStart, opener);
    if (closeAt === -1) {
      j += opener.openLen;
      continue;
    }
    const inner = text.slice(innerStart, closeAt);
    if (opener.singleLine && inner.includes("\n")) {
      // Inline math that spans lines is almost always a false match (e.g. two
      // currency `$` signs across lines) — skip this opener and continue.
      j += opener.openLen;
      continue;
    }
    const tex = sanitizeSnippet(inner);
    if (tex.length > 0) {
      out.push({
        start: src(j),
        end: src(closeAt + opener.close.length),
        display: opener.display,
        tex,
        raw: region.text.slice(map[innerStart] ?? 0, map[closeAt] ?? region.text.length),
      });
    }
    j = closeAt + opener.close.length;
  }
}

/** Find every math span across all comment regions of a document. */
export function scanTexSpans(regions: readonly CommentRegion[]): TexSpan[] {
  const spans: TexSpan[] = [];
  for (const region of regions) {
    scanRegion(region, spans);
  }
  return spans;
}

/** Return the span containing the given absolute offset, if any. */
export function spanAt(spans: readonly TexSpan[], offset: number): TexSpan | undefined {
  return spans.find((s) => offset >= s.start && offset < s.end);
}
