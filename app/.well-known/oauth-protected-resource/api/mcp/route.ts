import { metadonneesRessourceProtegee } from "@/lib/mcp/oauth-serveur";

export const dynamic = "force-dynamic";

/** Métadonnées de la ressource protégée /api/mcp (RFC 9728). */
export async function GET() {
  return metadonneesRessourceProtegee();
}
