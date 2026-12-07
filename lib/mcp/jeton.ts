/**
 * Jeton du connecteur Claude — logique PURE, testée.
 *
 * Le connecteur s'appelle avec une URL secrète (`/api/mcp/<jeton>`) ou
 * un en-tête `Authorization: Bearer <jeton>`. Le jeton attendu est
 * MCP_TOKEN si la variable est définie, sinon une empreinte dérivée de
 * la clé service Supabase (jamais la clé elle-même) : aucune
 * configuration à faire, et changer MCP_TOKEN révoque l'ancienne URL.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** Empreinte stable (43 caractères base64url) dérivée d'un secret. */
export function jetonDerive(secret: string): string {
  return createHmac("sha256", secret).update("ng-gestion:connecteur-claude:v1").digest("base64url").slice(0, 43);
}

/** Comparaison à temps constant ; faux si l'un des deux manque. */
export function jetonsEgaux(fourni: string | null | undefined, attendu: string | null | undefined): boolean {
  if (!fourni || !attendu) return false;
  const a = Buffer.from(fourni);
  const b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Jeton présenté par la requête : segment d'URL, sinon en-tête Bearer. */
export function jetonDepuisRequete(entetes: { get(nom: string): string | null }, jetonChemin?: string | null): string | null {
  const chemin = (jetonChemin ?? "").trim();
  if (chemin) return chemin;
  const auth = entetes.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  return m ? m[1]! : null;
}
