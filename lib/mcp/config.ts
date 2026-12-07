import "server-only";

import { createHmac } from "node:crypto";

import { jetonDerive } from "@/lib/mcp/jeton";
import { baseUrlPublique } from "@/lib/url-publique";

/**
 * Jeton attendu par le connecteur : MCP_TOKEN (Vercel) si défini, sinon
 * l'empreinte dérivée de la clé service Supabase. Null si rien n'est
 * configuré (le connecteur répond alors 503).
 */
export function jetonMcpAttendu(): string | null {
  const explicite = (process.env.MCP_TOKEN ?? "").trim();
  if (explicite) return explicite;
  const cleService = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return cleService ? jetonDerive(cleService) : null;
}

/** URL à coller dans Claude (Paramètres → Connecteurs), null si non configuré. */
export async function urlConnecteurMcp(): Promise<string | null> {
  const jeton = jetonMcpAttendu();
  if (!jeton) return null;
  return `${await baseUrlPublique()}/api/mcp/${jeton}`;
}

/**
 * Secret de signature OAuth (codes, jetons, identifiants de client) :
 * dérivé du même matériau que le jeton, sous une autre étiquette. Null
 * si rien n'est configuré.
 */
export function secretOauth(): string | null {
  const base = (process.env.MCP_TOKEN ?? "").trim() || (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!base) return null;
  return createHmac("sha256", base).update("ng-gestion:oauth:v1").digest("hex");
}

/** Adresse publique du connecteur (à entrer dans Claude), sans secret. */
export async function urlPubliqueMcp(): Promise<string> {
  return `${await baseUrlPublique()}/api/mcp`;
}
