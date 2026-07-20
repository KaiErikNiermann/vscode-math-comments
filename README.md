# Math in Comments

Render LaTeX math embedded in code comments, on hover, using a **local TeX
engine**. Put `$…$`, `$$…$$`, `\(…\)`, or `\[…\]` in a comment and hover it to
see the math typeset as a crisp vector image in the hover popover — the same
popover you get when hovering a function name.

*It renders nothing itself — it drives the LaTeX toolchain already on your
machine. See [Requirements](#requirements) for what to install.*

```ts
// The Gaussian integral: $\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}$
function gaussian() { /* … */ }

/**
 * Mass–energy equivalence:
 * \[
 *   E = mc^2
 * \]
 */
```

## How it works

1. Comments are extracted with a per-language, string-aware scanner (so a `$`
   inside a string literal is never mistaken for math).
2. Math delimiters are paired **only within a single comment region** — a stray
   `$$` in one comment can never accidentally pair with one in another comment
   somewhere else in the file.
3. The snippet is wrapped in a `standalone` LaTeX document (configurable
   packages/preamble), compiled by a local engine, and converted to SVG (or
   PNG) which is embedded in the hover.

Renders are cached on disk by content hash, so repeat hovers are instant.

## Requirements

> **This extension does not bundle or install a TeX distribution.** It has no
> renderer of its own — it *surfaces* the LaTeX toolchain already installed on
> your machine (the engine, `dvisvgm`/Ghostscript). You must install those
> tools yourself; the extension shells out to them and shows the result. The
> table below lists exactly what each configuration needs and where to get it.

### What your configuration needs

| If `render.engine` / `render.format` is… | You need on your `PATH`… |
| --- | --- |
| `latex` + `svg` **(default, recommended)** | `latex`, `dvisvgm` — **no Ghostscript** |
| `pdflatex` / `lualatex` / `xelatex` + `svg` | that engine, `dvisvgm`, **and** `mutool` *or* Ghostscript **< 10.01** (newer `gs` dropped the API dvisvgm's PDF route uses) |
| any PDF engine + `png` | that engine + **Ghostscript** (any modern version) |
| `latex` + `png` | **unsupported** — `latex` emits DVI, PNG needs a PDF engine |
| `custom` | whatever binaries your `render.recipe` steps invoke |

Additionally, the `standalone` LaTeX class and every package in
`render.packages` / `render.mathFont` / `render.preamble` must be installed in
your TeX distribution.

### Validate your setup

Run **`Math in Comments: Validate Toolchain & Configuration`** from the command
palette. It checks — against *your* machine — that the engine and converters
exist, that the engine/format combination is coherent, and that the required
LaTeX packages are installed (via `kpsewhich`), then reports any problems with a
concrete remedy. The same check runs on startup and only interrupts you if there
is a hard error.

### Installing the tools

Pick a **TeX distribution** (provides `latex`/`pdflatex`/…, `dvisvgm`, and
`kpsewhich`), plus **Ghostscript** and/or **mutool** only if your chosen route
needs them (see the table above).

| Platform | TeX distribution | Ghostscript | mutool |
| --- | --- | --- | --- |
| **Arch Linux** | `sudo pacman -S texlive-basic texlive-latex texlive-latexextra texlive-binextra` (`dvisvgm` is in `texlive-binextra`) | `sudo pacman -S ghostscript` | `sudo pacman -S mupdf-tools` |
| **Debian/Ubuntu** | `sudo apt install texlive-latex-recommended texlive-latex-extra dvisvgm` | `sudo apt install ghostscript` | `sudo apt install mupdf-tools` |
| **Fedora** | `sudo dnf install texlive-scheme-medium texlive-dvisvgm` | `sudo dnf install ghostscript` | `sudo dnf install mupdf` |
| **macOS** | [MacTeX](https://tug.org/mactex/) (`brew install --cask mactex`) or the smaller [BasicTeX](https://tug.org/mactex/morepackages.html) | `brew install ghostscript` | `brew install mupdf-tools` |
| **Windows** | [MiKTeX](https://miktex.org/) (installs missing packages on demand) or [TeX Live](https://tug.org/texlive/) | [Ghostscript](https://ghostscript.com/releases/gsdnld.html) | bundled with [MuPDF](https://mupdf.com/releases/) |

Installing individual LaTeX packages: **TeX Live** → `tlmgr install <name>`;
**MiKTeX** installs on demand (or via the MiKTeX Console); **MacTeX** includes
`tlmgr`. On the default `latex`+`svg` route you do **not** need Ghostscript.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `mathComments.enable` | `true` | Master on/off switch. |
| `mathComments.languages` | common code languages | Language ids the hover is active for. Extend to add file types. |
| `mathComments.enableForAllLanguages` | `false` | Activate for every language (fallback comment delimiters apply to unknown ones). |
| `mathComments.commentDelimiters` | `{}` | Per-language overrides for line/block/string delimiters. |
| `mathComments.render.engine` | `latex` | `latex` (DVI) · `pdflatex` · `lualatex` · `xelatex` · `custom`. |
| `mathComments.render.recipe` | `[]` | Full custom build recipe (used when engine is `custom`). |
| `mathComments.render.packages` | `amsmath, amssymb, amsfonts` | Extra `\usepackage`s. Add packages your snippets need. |
| `mathComments.render.mathFont` | `default` | Math font preset (`eulervm`, `mathpazo`, `newtxmath`, …) or any single-package font name. |
| `mathComments.render.preamble` | `[]` | Raw preamble lines (`\newcommand`, `\DeclareMathOperator`, …). |
| `mathComments.render.documentClassOptions` | `border=2pt,varwidth` | Options for the `standalone` class. |
| `mathComments.render.foreground` | `auto` | Glyph color; `auto` adapts to the theme, or a hex like `#cccccc`. |
| `mathComments.render.scale` | `1.6` | Size multiplier for the rendered math. |
| `mathComments.render.format` | `svg` | `svg` (vector) or `png` (raster, via Ghostscript). |
| `mathComments.render.timeoutMs` | `8000` | Per-compile timeout. |
| `mathComments.cache.enabled` | `true` | Cache rendered output on disk. |
| `mathComments.cache.directory` | `""` | Cache location (empty = extension global storage). |

### Adding packages

If a snippet uses a symbol that isn't available by default, add the package:

```jsonc
"mathComments.render.packages": ["amsmath", "amssymb", "amsfonts", "mathtools", "physics"]
```

### Math font

Set `mathComments.render.mathFont` to change the typeface used for math.
Presets: `eulervm`, `eulervm-digits`, `mathpazo`, `mathptmx`, `fourier`,
`kpfonts`, `lmodern`, `newtxmath`, `newpxmath`, `libertinus`, `concrete`. Any
other value is loaded as `\usepackage{<value>}`, so any single-package math
font installed in your TeX distribution works. Fonts that need options or
multiple packages can be set up via `mathComments.render.preamble` instead.

```jsonc
"mathComments.render.mathFont": "eulervm"
```

### Custom build recipe

For full control (e.g. LuaLaTeX with a multi-pass build), set the engine to
`custom` and supply a recipe. Steps run in a temp directory; placeholders:
`${tex}`, `${jobname}`, `${dir}`, `${pdf}`, `${dvi}`, `${out}` (the final file
the recipe must produce, named `snippet.<format>`).

```jsonc
"mathComments.render.engine": "custom",
"mathComments.render.format": "svg",
"mathComments.render.recipe": [
  { "command": "lualatex", "args": ["-interaction=nonstopmode", "-halt-on-error", "${tex}"] },
  { "command": "dvisvgm",  "args": ["--pdf", "--no-fonts", "--zoom=1.6", "--output=${out}", "${pdf}"] }
]
```

## Error handling

When compilation fails, the hover shows the LaTeX error and, where possible, an
actionable hint — e.g. a missing package or undefined command points you at the
relevant setting. Full logs are in the **Math in Comments** output channel
(`Math in Comments: Show Log`).

## Commands

- `Math in Comments: Validate Toolchain & Configuration` — checks the engine,
  converters, engine/format coherence, and required LaTeX packages against your
  machine, reporting each problem with a remedy.
- `Math in Comments: Clear Render Cache`
- `Math in Comments: Show Log`

## Escaped strings (Python docstrings)

Some languages express doc text as **string literals**, not comments, so
backslashes must be doubled to satisfy the host language. In a Python docstring,
`\cdot` triggers a Pylance *"unsupported escape sequence"* warning, so you write
`\\cdot`:

```python
def net(q, p, d):
    """Net revenue: $r = q \\cdot p \\cdot (1 - d)$."""
```

Inside escaped string literals the extension **un-escapes `\\` → `\`** before
rendering (pairwise, left-to-right), so both Pylance and the renderer are happy.
A genuine LaTeX line break, written `\\\\` in a docstring, correctly becomes
`\\`. **Raw strings** (`r"""..."""`) are exempt — write LaTeX directly. This
un-escaping applies *only* to string-literal docs; in real comments (`#`, `//`,
`/* */`) backslashes stay literal, so a `\\` line break in a matrix is preserved.

## Limitations

- Comment detection is delimiter-based, not a full parse. Nested block comments
  (Rust/Swift) and exotic string literals (raw strings, regex literals) are
  approximated. A tree-sitter backend is a planned robustness upgrade.
- Inline `$…$` may wrap across lines (docstrings do this constantly), but a
  candidate span is rejected when it reads as prose rather than math — so
  currency like `$5 today and $10` does not render. Content carrying a LaTeX
  marker (`\`, `^`, `_`, `{}`, `=`) is always accepted, as are bare symbols and
  intervals (`$n$`, `$1.0$`, `$[0,1]$`). Spans containing a blank line, or
  wrapping over more than four lines, are not treated as one expression.
- `${…}` is treated as template/shell interpolation, never as math.
- Only triple-quoted strings in **documentation position** (the first thing on
  their line) are scanned. A template blob such as `_INDEX = """<html>…"""` is
  data, not documentation, and is skipped.

## License

MIT
