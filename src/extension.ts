import * as vscode from "vscode";
import path from "node:path";
import { affectsConfig, readConfig, type MathCommentsConfig } from "./config.js";
import { logger } from "./util/logger.js";
import { RenderCache } from "./render/cache.js";
import { LatexRenderer } from "./render/latexRenderer.js";
import { checkToolchain } from "./render/toolchain.js";
import { MathHoverProvider } from "./hover/mathHoverProvider.js";

function cacheDir(config: MathCommentsConfig, context: vscode.ExtensionContext): string {
  return config.cacheDirectory.trim() || path.join(context.globalStorageUri.fsPath, "cache");
}

function buildSelector(config: MathCommentsConfig): vscode.DocumentFilter[] {
  const schemes = ["file", "untitled"];
  if (config.enableForAllLanguages) {
    return schemes.map((scheme) => ({ scheme }));
  }
  return config.languages.flatMap((language) => schemes.map((scheme) => ({ scheme, language })));
}

export function activate(context: vscode.ExtensionContext): void {
  const channel = vscode.window.createOutputChannel("Math in Comments");
  logger.init(channel);
  context.subscriptions.push(channel);

  let config = readConfig();
  const cache = new RenderCache(cacheDir(config, context), config.cacheEnabled);
  const renderer = new LatexRenderer(config, cache);
  const provider = new MathHoverProvider(config, renderer);

  let hoverRegistration = vscode.languages.registerHoverProvider(buildSelector(config), provider);
  context.subscriptions.push({ dispose: () => hoverRegistration.dispose() });

  const reportToolchain = async (interactive: boolean): Promise<void> => {
    const status = await checkToolchain(config);
    if (status.ok) {
      logger.info(`Toolchain OK: ${status.checked.join(", ")}`);
      if (interactive) {
        void vscode.window.showInformationMessage(`Math in Comments: TeX toolchain OK (${status.checked.join(", ")}).`);
      }
      return;
    }
    const message = `Math in Comments: missing tools — ${status.missing.join(", ")}. Math rendering will fail until they are installed.`;
    logger.warn(message);
    const choice = await vscode.window.showWarningMessage(message, "Show Log");
    if (choice === "Show Log") {
      logger.show();
    }
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("mathComments.showLog", () => logger.show()),
    vscode.commands.registerCommand("mathComments.checkToolchain", () => reportToolchain(true)),
    vscode.commands.registerCommand("mathComments.clearCache", async () => {
      const removed = await cache.clear();
      void vscode.window.showInformationMessage(`Math in Comments: cleared ${removed} cached render(s).`);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!affectsConfig(event)) {
        return;
      }
      config = readConfig();
      cache.update(cacheDir(config, context), config.cacheEnabled);
      renderer.update(config);
      provider.update(config);
      hoverRegistration.dispose();
      hoverRegistration = vscode.languages.registerHoverProvider(buildSelector(config), provider);
      logger.info("Configuration reloaded.");
    }),
  );


  void reportToolchain(false);
  logger.info("Math in Comments activated.");
}

export function deactivate(): void {
  // Registrations are disposed via context.subscriptions.
}
