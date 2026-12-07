/**
 * OAuth 2.1 SANS base de données pour le connecteur Claude — logique
 * PURE, testée. Tout ce que le serveur remet (identifiant de client,
 * code d'autorisation, jetons d'accès et de rafraîchissement) est un
 * message signé HMAC : il se vérifie sans rien stocker. La sécurité
 * repose sur PKCE (le code ne vaut qu'avec le vérificateur que Claude
 * seul connaît), des durées courtes et la signature.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type ChargeOauth =
  | { kind: "client"; redirect_uris: string[]; name: string; iat: number }
  | { kind: "code"; client_id: string; redirect_uri: string; code_challenge: string; sub: string; exp: number; iat: number }
  | { kind: "access"; sub: string; client_id: string; exp: number; iat: number }
  | { kind: "refresh"; sub: string; client_id: string; exp: number; iat: number };

export const DUREE_CODE_S = 5 * 60;
export const DUREE_ACCES_S = 7 * 24 * 3600;
export const DUREE_RAFRAICHISSEMENT_S = 180 * 24 * 3600;
export const PORTEE = "ng-gestion";

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

function empreinte(secret: string, donnees: string): string {
  return createHmac("sha256", secret).update(donnees).digest("base64url");
}

/** Message signé : base64url(JSON).signature. */
export function signer(charge: ChargeOauth, secret: string): string {
  const corps = b64(JSON.stringify(charge));
  return `${corps}.${empreinte(secret, corps)}`;
}

/** Charge vérifiée (signature, structure, expiration), null sinon. */
export function verifier(message: string | null | undefined, secret: string, maintenantS: number = Math.floor(Date.now() / 1000)): ChargeOauth | null {
  if (!message || typeof message !== "string") return null;
  const [corps, signature, ...reste] = message.split(".");
  if (!corps || !signature || reste.length > 0) return null;
  const attendue = empreinte(secret, corps);
  const a = Buffer.from(signature);
  const b = Buffer.from(attendue);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let charge: ChargeOauth;
  try {
    charge = JSON.parse(Buffer.from(corps, "base64url").toString("utf8")) as ChargeOauth;
  } catch {
    return null;
  }
  if (!charge || typeof charge !== "object" || typeof charge.kind !== "string") return null;
  if ("exp" in charge && (typeof charge.exp !== "number" || charge.exp <= maintenantS)) return null;
  return charge;
}

/** PKCE S256 : base64url(sha256(verifier)) doit valoir le challenge reçu à l'autorisation. */
export function pkceValide(codeVerifier: string | null | undefined, codeChallenge: string): boolean {
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) return false;
  const calcule = createHash("sha256").update(codeVerifier).digest("base64url");
  const a = Buffer.from(calcule);
  const b = Buffer.from(codeChallenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** URL de retour acceptable : https (ou http://localhost pour les outils locaux), sans fragment. */
export function redirectUriAcceptable(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/** Enregistrement dynamique (RFC 7591) : identifiant de client signé portant ses URL de retour. */
export function enregistrerClient(corps: unknown, secret: string, maintenantS: number = Math.floor(Date.now() / 1000)): { ok: true; client_id: string; redirect_uris: string[]; name: string } | { ok: false; erreur: string } {
  const o = (corps && typeof corps === "object" ? corps : {}) as Record<string, unknown>;
  const uris = Array.isArray(o.redirect_uris) ? o.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (uris.length === 0 || uris.length > 10) return { ok: false, erreur: "redirect_uris requis (1 à 10 adresses)." };
  if (!uris.every(redirectUriAcceptable)) return { ok: false, erreur: "redirect_uris : https uniquement (ou http://localhost)." };
  const name = typeof o.client_name === "string" ? o.client_name.slice(0, 80) : "Client";
  const client_id = signer({ kind: "client", redirect_uris: uris, name, iat: maintenantS }, secret);
  return { ok: true, client_id, redirect_uris: uris, name };
}

/** Ajoute code/state (ou error) à l'URL de retour. */
export function urlRetour(redirectUri: string, params: Record<string, string | undefined>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

export type DemandeAutorisation = {
  client: Extract<ChargeOauth, { kind: "client" }>;
  client_id: string;
  redirect_uri: string;
  state: string | undefined;
  code_challenge: string;
};

/**
 * Paramètres d'une demande d'autorisation vérifiés : client connu,
 * URL de retour déclarée, PKCE S256 présent. Erreur lisible sinon.
 */
export function lireDemandeAutorisation(q: Record<string, string | undefined>, secret: string): { ok: true; demande: DemandeAutorisation } | { ok: false; erreur: string } {
  const client = q.client_id ? verifier(q.client_id, secret) : null;
  if (!client || client.kind !== "client") return { ok: false, erreur: "Client inconnu : recommencez l'ajout du connecteur dans Claude." };
  if ((q.response_type ?? "code") !== "code") return { ok: false, erreur: "response_type doit valoir « code »." };
  const redirect_uri = q.redirect_uri ?? client.redirect_uris[0]!;
  if (!client.redirect_uris.includes(redirect_uri)) return { ok: false, erreur: "Adresse de retour non déclarée par ce client." };
  if ((q.code_challenge_method ?? "") !== "S256" || !q.code_challenge) return { ok: false, erreur: "PKCE S256 obligatoire." };
  return { ok: true, demande: { client, client_id: q.client_id!, redirect_uri, state: q.state, code_challenge: q.code_challenge } };
}
