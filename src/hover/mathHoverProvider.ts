import * as vscode from "vscode";
import type { MathCommentsConfig } from "../config.js";
import { extractComments } from "../comments/commentExtractor.js";
import { getCommentSyntax } from "../comments/languageComments.js";
import { scanTexSpans, spanAt, type TexSpan } from "../tex/texScanner.js";
import type { LatexRenderer } from "../render/latexRenderer.js";
import type { RenderOutcome } from "../render/types.js";

interface ScanEntry {
  readonly version: number;
  readonly spans: readonly TexSpan[];
}

const TRUSTED = { enabledCommands: ["mathComments.showLog", "mathComments.checkToolchain"] };

export class MathHoverProvider implements vscode.HoverProvider {
  private readonly scanCache = new Map<string, ScanEntry>();

  constructor(
    private config: MathCommentsConfig,
    private readonly renderer: LatexRenderer,
  ) {}

  update(config: MathCommentsConfig): void {
    this.config = config;
    this.scanCache.clear();
  }

  private spansFor(document: vscode.TextDocument): readonly TexSpan[] {
    const uri = document.uri.toString();
    const cached = this.scanCache.get(uri);
    if (cached && cached.version === document.version) {
      return cached.spans;
    }
    const syntax = getCommentSyntax(document.languageId, this.config.commentDelimiters);
    const regions = extractComments(document.getText(), syntax);
    const spans = scanTexSpans(regions);
    this.scanCache.set(uri, { version: document.version, spans });
    return spans;
  }

  /** Resolve the glyph color, honoring an explicit override or the theme. */
  private resolveColor(): string {
    const fg = this.config.foreground.trim();
    if (fg && fg.toLowerCase() !== "auto") {
      return fg.replace(/^#/u, "");
    }
    const kind = vscode.window.activeColorTheme.kind;
    const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
    return dark ? "E6E6E6" : "1E1E1E";
  }

  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken,
  ): Promise<vscode.Hover | undefined> {
    if (!this.config.enable) {
      return undefined;
    }
    const spans = this.spansFor(document);
    if (spans.length === 0) {
      return undefined;
    }
    const span = spanAt(spans, document.offsetAt(position));
    if (!span) {
      return undefined;
    }

    const controller = new AbortController();
    const sub = token.onCancellationRequested(() => controller.abort());
    let outcome: RenderOutcome;
    try {
      outcome = await this.renderer.render(
        { tex: span.tex, display: span.display, colorHex: this.resolveColor() },
        controller.signal,
      );
    } finally {
      sub.dispose();
    }

    if (outcome.kind === "cancelled" || token.isCancellationRequested) {
      return undefined;
    }
    const range = new vscode.Range(document.positionAt(span.start), document.positionAt(span.end));
    return new vscode.Hover(buildMarkdown(outcome, span), range);
  }
}

function buildMarkdown(outcome: RenderOutcome, span: TexSpan): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.isTrusted = TRUSTED;
  md.supportHtml = true;
  switch (outcome.kind) {
    case "ok": {
      md.appendMarkdown(`![math](${outcome.dataUri})`);
      return md;
    }
    case "error": {
      md.appendMarkdown(`$(error) **Math render error** — ${escapeInline(outcome.error.summary)}\n\n`);
      md.appendCodeblock(outcome.error.detail, "latex-log");
      if (outcome.error.hint) {
        md.appendMarkdown(`\n${outcome.error.hint}\n`);
      }
      md.appendMarkdown(`\n[Show log](command:mathComments.showLog) · \`${escapeInline(span.tex)}\``);
      return md;
    }
    case "toolMissing": {
      const missing = outcome.missing.map((m) => "`" + m + "`").join(", ");
      md.appendMarkdown(`$(warning) **TeX toolchain incomplete** — missing: ${missing}.\n\n`);
      md.appendMarkdown("Install the missing tools, then [re-check the toolchain](command:mathComments.checkToolchain).");
      return md;
    }
    case "cancelled": {
      return md;
    }
  }
}

function escapeInline(text: string): string {
  return text.replace(/`/gu, "​`").replace(/\n/gu, " ");
}
