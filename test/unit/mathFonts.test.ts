import { test } from "node:test";
import assert from "node:assert/strict";
import { mathFontPreamble } from "../../src/render/mathFonts.js";

test("default/none/empty yield no font preamble", () => {
  assert.deepEqual(mathFontPreamble("default"), []);
  assert.deepEqual(mathFontPreamble(""), []);
  assert.deepEqual(mathFontPreamble("none"), []);
  assert.deepEqual(mathFontPreamble("  Default  "), []);
});

test("eulervm preset loads the eulervm package", () => {
  assert.deepEqual(mathFontPreamble("eulervm"), [String.raw`\usepackage{eulervm}`]);
});

test("multi-package preset loads all required packages", () => {
  assert.deepEqual(mathFontPreamble("newtxmath"), [String.raw`\usepackage{newtxtext}`, String.raw`\usepackage{newtxmath}`]);
});

test("unknown font is treated as a bare package name", () => {
  assert.deepEqual(mathFontPreamble("stix2"), [String.raw`\usepackage{stix2}`]);
});

test("unknown font is sanitized to a TeX-safe token (no injection)", () => {
  assert.deepEqual(mathFontPreamble(String.raw`foo}\input{/etc/passwd`), [String.raw`\usepackage{fooinputetcpasswd}`]);
});
