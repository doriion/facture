import { metadonneesServeurAutorisation } from "@/lib/mcp/oauth-serveur";

export const dynamic = "force-dynamic";

/** Découverte OAuth du connecteur Claude (RFC 8414). */
export async function GET() {
  return metadonneesServeurAutorisation();
}
