import "server-only";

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
