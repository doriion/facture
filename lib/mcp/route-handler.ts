import "server-only";

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { jetonMcpAttendu } from "@/lib/mcp/config";
import { avecSessionMcp } from "@/lib/mcp/contexte";
import { jetonDepuisRequete, jetonsEgaux } from "@/lib/mcp/jeton";
import { compteDepuisJetonAcces } from "@/lib/mcp/oauth-serveur";
import { creerServeurMcp } from "@/lib/mcp/serveur";
import { sessionProprietaire } from "@/lib/mcp/session";
import { baseUrlPublique } from "@/lib/url-publique";

/**
 * Point d'entrée du connecteur Claude (MCP, transport HTTP sans état) :
 * jeton vérifié, session du propriétaire posée dans le contexte, puis
 * la requête JSON-RPC est confiée au serveur d'outils.
 */
export async function traiterRequeteMcp(request: Request, jetonChemin?: string | null): Promise<Response> {
  const attendu = jetonMcpAttendu();
  if (!attendu) return Response.json({ error: "Connecteur non configuré." }, { status: 503 });
  // Deux façons d'entrer : le jeton (URL secrète ou Bearer) ou un jeton
  // d'accès OAuth délivré après « Autoriser » dans l'application.
  const parJeton = jetonsEgaux(jetonDepuisRequete(request.headers, jetonChemin), attendu);
  const parOauth = !parJeton && !jetonChemin && compteDepuisJetonAcces(request.headers) !== null;
  if (!parJeton && !parOauth) {
    // Le WWW-Authenticate indique à Claude où découvrir le serveur
    // d'autorisation : il enchaîne alors sur la connexion OAuth.
    const base = await baseUrlPublique();
    return Response.json(
      { error: "Jeton invalide." },
      { status: 401, headers: { "WWW-Authenticate": `Bearer realm="NG Gestion", resource_metadata="${base}/.well-known/oauth-protected-resource"` } },
    );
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
