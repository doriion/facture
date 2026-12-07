import "server-only";

import { secretOauth } from "@/lib/mcp/config";
import { DUREE_ACCES_S, DUREE_RAFRAICHISSEMENT_S, PORTEE, enregistrerClient, pkceValide, signer, verifier } from "@/lib/mcp/oauth";
import { baseUrlPublique } from "@/lib/url-publique";

const json = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  Response.json(corps, { status, headers: { "cache-control": "no-store", ...entetes } });
const erreur = (code: string, description: string, status = 400) => json({ error: code, error_description: description }, status);

/** Métadonnées du serveur d'autorisation (RFC 8414), découvertes par Claude. */
export async function metadonneesServeurAutorisation(): Promise<Response> {
  const base = await baseUrlPublique();
  return json({
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [PORTEE],
  });
}

/** Métadonnées de la ressource protégée (RFC 9728) : qui délivre les jetons pour /api/mcp. */
export async function metadonneesRessourceProtegee(): Promise<Response> {
  const base = await baseUrlPublique();
  return json({
    resource: `${base}/api/mcp`,
    authorization_servers: [base],
    bearer_methods_supported: ["header"],
    scopes_supported: [PORTEE],
    resource_name: "NG Gestion",
  });
}

/** Enregistrement dynamique d'un client (RFC 7591) : Claude s'y présente tout seul. */
export async function enregistrerClientOauth(request: Request): Promise<Response> {
  const secret = secretOauth();
  if (!secret) return erreur("temporarily_unavailable", "Connecteur non configuré.", 503);
  let corps: unknown;
  try {
    corps = await request.json();
  } catch {
    return erreur("invalid_client_metadata", "Corps JSON attendu.");
  }
  const r = enregistrerClient(corps, secret);
  if (!r.ok) return erreur("invalid_redirect_uri", r.erreur);
  return json(
    {
      client_id: r.client_id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: r.name,
      redirect_uris: r.redirect_uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: PORTEE,
    },
    201,
  );
}

async function lireParametres(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const o = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v ?? "")]));
  }
  const texte = await request.text();
  return Object.fromEntries(new URLSearchParams(texte).entries());
}

function paireDeJetons(sub: string, clientId: string, secret: string) {
  const maintenant = Math.floor(Date.now() / 1000);
  return {
    access_token: signer({ kind: "access", sub, client_id: clientId, exp: maintenant + DUREE_ACCES_S, iat: maintenant }, secret),
    token_type: "Bearer",
    expires_in: DUREE_ACCES_S,
    refresh_token: signer({ kind: "refresh", sub, client_id: clientId, exp: maintenant + DUREE_RAFRAICHISSEMENT_S, iat: maintenant }, secret),
    scope: PORTEE,
  };
}

/** Échange du code (PKCE) ou du jeton de rafraîchissement contre des jetons. */
export async function delivrerJetons(request: Request): Promise<Response> {
  const secret = secretOauth();
  if (!secret) return erreur("temporarily_unavailable", "Connecteur non configuré.", 503);
  const p = await lireParametres(request);

  if (p.grant_type === "authorization_code") {
    const code = verifier(p.code, secret);
    if (!code || code.kind !== "code") return erreur("invalid_grant", "Code inconnu ou expiré : recommencez la connexion dans Claude.");
    if (p.client_id && p.client_id !== code.client_id) return erreur("invalid_grant", "Le code ne correspond pas à ce client.");
    if (p.redirect_uri && p.redirect_uri !== code.redirect_uri) return erreur("invalid_grant", "Adresse de retour différente de celle de l'autorisation.");
    if (!pkceValide(p.code_verifier, code.code_challenge)) return erreur("invalid_grant", "Vérification PKCE échouée.");
    return json(paireDeJetons(code.sub, code.client_id, secret));
  }

  if (p.grant_type === "refresh_token") {
    const r = verifier(p.refresh_token, secret);
    if (!r || r.kind !== "refresh") return erreur("invalid_grant", "Jeton de rafraîchissement inconnu ou expiré : reconnectez le connecteur dans Claude.");
    if (p.client_id && p.client_id !== r.client_id) return erreur("invalid_grant", "Jeton d'un autre client.");
    return json(paireDeJetons(r.sub, r.client_id, secret));
  }

  return erreur("unsupported_grant_type", "grant_type attendu : authorization_code ou refresh_token.");
}

/** Jeton d'accès Bearer valable → identifiant du compte, sinon null. */
export function compteDepuisJetonAcces(entetes: { get(nom: string): string | null }): string | null {
  const secret = secretOauth();
  if (!secret) return null;
  const m = /^Bearer\s+(\S+)$/i.exec((entetes.get("authorization") ?? "").trim());
  const charge = m ? verifier(m[1]!, secret) : null;
  return charge && charge.kind === "access" ? charge.sub : null;
}
