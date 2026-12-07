import { enregistrerClientOauth } from "@/lib/mcp/oauth-serveur";

export const dynamic = "force-dynamic";

/** Enregistrement dynamique du client OAuth (Claude) — RFC 7591. */
export async function POST(request: Request) {
  return enregistrerClientOauth(request);
}
