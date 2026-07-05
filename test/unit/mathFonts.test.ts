import { test } from "node:test";
import assert from "node:assert/strict";
import { mathFontPackages, mathFontPreamble, usepackageNames } from "../../src/render/mathFonts.js";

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

test("usepackageNames extracts names, skipping options and splitting groups", () => {
  assert.deepEqual(usepackageNames([String.raw`\usepackage[euler-digits]{eulervm}`]), ["eulervm"]);
  assert.deepEqual(usepackageNames([String.raw`\usepackage{amsmath,amssymb}`]), ["amsmath", "amssymb"]);
  assert.deepEqual(usepackageNames([String.raw`\newcommand{\x}{1}`]), []);
  assert.deepEqual(usepackageNames([String.raw`\usepackage{a}\usepackage[b]{c}`]), ["a", "c"]);
});

test("mathFontPackages returns the packages a preset needs", () => {
  assert.deepEqual(mathFontPackages("newtxmath"), ["newtxtext", "newtxmath"]);
  assert.deepEqual(mathFontPackages("eulervm-digits"), ["eulervm"]);
  assert.deepEqual(mathFontPackages("default"), []);
});
