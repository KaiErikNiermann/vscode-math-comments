import type { RenderFormat } from "../config.js";
import type { ParsedTexError } from "./errorParser.js";

export type RenderOutcome =
  | { readonly kind: "ok"; readonly dataUri: string; readonly format: RenderFormat }
  | { readonly kind: "error"; readonly error: ParsedTexError }
  | { readonly kind: "toolMissing"; readonly missing: readonly string[] }
  | { readonly kind: "cancelled" };
