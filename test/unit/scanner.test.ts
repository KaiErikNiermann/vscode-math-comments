import { test } from "node:test";
import assert from "node:assert/strict";
import { extractComments } from "../../src/comments/commentExtractor.js";
import { getCommentSyntax } from "../../src/comments/languageComments.js";
import { scanTexSpans, spanAt, type TexSpan } from "../../src/tex/texScanner.js";

function spansFor(source: string, languageId: string): TexSpan[] {
  const syntax = getCommentSyntax(languageId, {});
  return scanTexSpans(extractComments(source, syntax));
}

test("inline $...$ in a line comment is detected", () => {
  const src = "// mass-energy $E = mc^2$ here\nconst x = 1;";
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.display, false);
  assert.equal(spans[0]?.tex, "E = mc^2");
});

test("$$ display in a block comment is detected", () => {
  const src = "/* euler $$e^{i\\pi}+1=0$$ */\nx();";
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.display, true);
  assert.equal(spans[0]?.tex, String.raw`e^{i\pi}+1=0`);
});

test("stray $$ in two separate comments never pair across the file", () => {
  const src = ["// opening $$ but no close here", "function a() {}", "function b() {}", "// later $$ also alone"].join("\n");
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 0, "delimiters must only pair within a single comment region");
});

test(String.raw`multi-line \[ \] across consecutive // lines is coalesced`, () => {
  const src = [String.raw`// \[`, "//   E = mc^2", String.raw`// \]`, "code();"].join("\n");
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.display, true);
  assert.equal(spans[0]?.tex, "E = mc^2");
});

test("$ inside a string literal is not treated as a comment", () => {
  const src = 'const s = "// not a comment $x$";\n';
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 0);
});

test(String.raw`escaped \$ is not a delimiter`, () => {
  const src = "// price \\$5 and \\$10, no math\n";
  const spans = spansFor(src, "typescript");
  assert.equal(spans.length, 0);
});

test("inline $ math may not span lines (currency across lines ignored)", () => {
  const src = ["// costs $5", "// or maybe $10"].join("\n");
  const spans = spansFor(src, "typescript");
  // Each line has a single unmatched $, and coalescing would span a newline —
  // inline math is single-line only, so nothing renders.
  assert.equal(spans.length, 0);
});

test("python docstring triple-quote is treated as a comment region", () => {
  const src = ['def f():', String.raw`    """Returns $\alpha$ scaled."""`, "    return 1"].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, String.raw`\alpha`);
});

test("spanAt finds the containing span by offset", () => {
  const src = "// $a+b$";
  const spans = spansFor(src, "typescript");
  const span = spans[0];
  assert.ok(span);
  assert.ok(spanAt(spans, span.start));
  assert.ok(spanAt(spans, span.end - 1));
  assert.equal(spanAt(spans, span.end), undefined);
});

test("python docstring un-escapes doubled backslashes (\\\\cdot -> \\cdot)", () => {
  // Actual source contains `\\cdot` (two backslashes), as a user writes to keep
  // Pylance happy about unsupported escape sequences.
  const src = ["def f():", '    """net $r = q \\\\cdot p$"""', "    return 1"].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "r = q \\cdot p");
  // The source range still spans the original (doubled) text for the hover.
  assert.equal(spans[0]?.raw, "r = q \\\\cdot p");
});

test("python raw docstring does NOT un-escape backslashes", () => {
  const src = ["def f():", '    r"""$a \\\\ b$"""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "a \\\\ b");
});

test("real # comment keeps \\\\ (a LaTeX line break must not be collapsed)", () => {
  const src = "# $$a \\\\ b$$";
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "a \\\\ b");
});

test("escaped display delimiters in a docstring decode then match", () => {
  const src = ["def f():", '    """math \\\\[ a=b \\\\] done"""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.display, true);
  assert.equal(spans[0]?.tex, "a=b");
});

test("quadrupled backslash in docstring collapses to a LaTeX line break", () => {
  // `\\\\\\\\` in the JS test string = eight backslashes in source = `\\\\` (four)
  // ... which decodes pairwise to `\\` (two) = a genuine LaTeX line break.
  const src = ["def f():", '    """$a \\\\\\\\ b$"""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "a \\\\ b");
});

test("a non-docstring triple-quoted string (HTML/JS template) is not scanned", () => {
  // Regression: `_INDEX = """<html>…"""` is a template blob, not documentation.
  // Its JS `${…}` interpolations must not be mistaken for `$…$` math.
  const src = '_INDEX = """<div class="${c.mark}">${esc(c.name)}</div>${tail}"""';
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 0);
});

test("a real docstring is still scanned even when indented or raw-prefixed", () => {
  const plain = ["def f():", '    """area $a = b$"""'].join("\n");
  assert.equal(spansFor(plain, "python").length, 1);
  const raw = ["def f():", '    r"""det $\\det(A) = 0$"""'].join("\n");
  assert.equal(spansFor(raw, "python").length, 1);
});

test("${…} interpolation is not math, even inside a real docstring", () => {
  const src = ["def f():", '    """Set ${HOME} then ${PATH} before running."""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 0);
});

test("inline math wrapped across lines is captured", () => {
  // Regression: docstrings wrap math to fit line limits; the old rule rejected
  // any newline, losing the real math AND pairing the stray delimiters.
  const src = ["def f():", '    """rate $x = a +', '    b$ done."""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "x = a +\n    b");
});

test("two wrapped equations in a row pair correctly (no prose swallowed)", () => {
  const src = ["def f():", '    """$x =', '    1$, with $y =', '    2$."""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 2);
  assert.equal(spans[0]?.tex, "x =\n    1");
  assert.equal(spans[1]?.tex, "y =\n    2");
});

test("currency on one line reads as prose and is not math", () => {
  const src = "// it costs $5 today and $10 tomorrow";
  assert.equal(spansFor(src, "typescript").length, 0);
});

test("signal-less real math (symbols, numbers, intervals) is still accepted", () => {
  // These carry no `\`, `^`, `_`, `{}` or `=` but are genuine math from real
  // docstrings — the prose guard must not reject them.
  for (const snippet of ["n", "1.0", "[0,1]", "[-1, 1]", "X", "1/N"]) {
    const spans = spansFor(`// value $${snippet}$ here`, "typescript");
    assert.equal(spans.length, 1, `expected ${snippet} to be math`);
    assert.equal(spans[0]?.tex, snippet);
  }
});

test("a blank line inside a candidate span rejects it as math", () => {
  const src = ["def f():", '    """$x = 1', "", '    y = 2$"""'].join("\n");
  const spans = spansFor(src, "python");
  assert.equal(spans.length, 0);
});

test("block comment JSDoc gutter is stripped from multi-line display math", () => {
  const src = ["/**", String.raw` * \[`, " *   a = b", String.raw` * \]`, " */"].join("\n");
  const spans = spansFor(src, "javascript");
  assert.equal(spans.length, 1);
  assert.equal(spans[0]?.tex, "a = b");
});
