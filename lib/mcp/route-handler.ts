import "server-only";

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { jetonMcpAttendu } from "@/lib/mcp/config";
import { avecSessionMcp } from "@/lib/mcp/contexte";
import { jetonDepuisRequete, jetonsEgaux } from "@/lib/mcp/jeton";
import { creerServeurMcp } from "@/lib/mcp/serveur";
import { sessionProprietaire } from "@/lib/mcp/session";

/**
 * Point d'entrée du connecteur Claude (MCP, transport HTTP sans état) :
 * jeton vérifié, session du propriétaire posée dans le contexte, puis
 * la requête JSON-RPC est confiée au serveur d'outils.
 */
export async function traiterRequeteMcp(request: Request, jetonChemin?: string | null): Promise<Response> {
  const attendu = jetonMcpAttendu();
  if (!attendu) return Response.json({ error: "Connecteur non configuré." }, { status: 503 });
  if (!jetonsEgaux(jetonDepuisRequete(request.headers, jetonChemin), attendu)) {
    return Response.json({ error: "Jeton invalide." }, { status: 401 });
  }

  let session;
  try {
    session = await sessionProprietaire();
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Session impossible." }, { status: 500 });
  }

  return avecSessionMcp(session, async () => {
    const server = creerServeurMcp();
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  });
}
