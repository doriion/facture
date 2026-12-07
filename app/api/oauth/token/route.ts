import { delivrerJetons } from "@/lib/mcp/oauth-serveur";

export const dynamic = "force-dynamic";

/** Point de jetons OAuth : code + PKCE, ou rafraîchissement. */
export async function POST(request: Request) {
  return delivrerJetons(request);
}
