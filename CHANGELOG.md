# Changelog

## 0.1.0

Initial release.

- Hover rendering of LaTeX math in code comments via a local TeX engine.
- Supports `$…$`, `$$…$$`, `\(…\)`, `\[…\]`; delimiters pair only within a
  single comment region.
- String-aware, per-language comment extraction with coalescing of consecutive
  line comments and stripping of block-comment gutters.
- Configurable engine, build recipe, packages, preamble, scale, color, and
  output format (SVG/PNG). Disk-cached renders.
- Theme-aware glyph color; actionable error surfacing for missing packages /
  undefined commands and an incomplete toolchain.
- Default engine `latex` (DVI → SVG via dvisvgm) — fast, crisp, no Ghostscript.
- Configurable math font (`render.mathFont`) with curated presets (eulervm, …).
- Un-escaping of doubled backslashes in escaped-string docs (Python docstrings).
- Configuration validation: probes engine/converter binaries, engine↔format
  coherence, and installed LaTeX packages (`kpsewhich`), each with a remedy.
  Surfaced via `Math in Comments: Validate Toolchain & Configuration`.
