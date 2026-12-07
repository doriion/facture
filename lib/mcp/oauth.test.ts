import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { enregistrerClient, lireDemandeAutorisation, pkceValide, redirectUriAcceptable, signer, urlRetour, verifier } from "./oauth";

const SECRET = "secret-de-test";
const T = 1_800_000_000;

describe("OAuth sans base du connecteur Claude", () => {
  it("un message signé se relit, un message altéré ou d'un autre secret non", () => {
    const m = signer({ kind: "access", sub: "u1", client_id: "c", exp: T + 100, iat: T }, SECRET);
    expect(verifier(m, SECRET, T)).toMatchObject({ kind: "access", sub: "u1" });
    expect(verifier(m, "autre", T)).toBeNull();
    expect(verifier(m.slice(0, -2) + "xx", SECRET, T)).toBeNull();
    expect(verifier(m + ".extra", SECRET, T)).toBeNull();
    expect(verifier("n'importe quoi", SECRET, T)).toBeNull();
    expect(verifier(null, SECRET, T)).toBeNull();
  });

  it("l'expiration est respectée ; un client (sans exp) ne périme pas", () => {
    const acces = signer({ kind: "access", sub: "u1", client_id: "c", exp: T + 10, iat: T }, SECRET);
    expect(verifier(acces, SECRET, T + 9)).not.toBeNull();
    expect(verifier(acces, SECRET, T + 10)).toBeNull();
    const client = signer({ kind: "client", redirect_uris: ["https://claude.ai/cb"], name: "Claude", iat: T }, SECRET);
    expect(verifier(client, SECRET, T + 10_000_000)).toMatchObject({ kind: "client" });
  });

  it("PKCE S256", () => {
    const verif = "v".repeat(43);
    const challenge = createHash("sha256").update(verif).digest("base64url");
    expect(pkceValide(verif, challenge)).toBe(true);
    expect(pkceValide("w".repeat(43), challenge)).toBe(false);
    expect(pkceValide("court", challenge)).toBe(false);
    expect(pkceValide(null, challenge)).toBe(false);
  });

  it("URL de retour : https ou localhost, jamais de fragment", () => {
    expect(redirectUriAcceptable("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(redirectUriAcceptable("http://localhost:3000/cb")).toBe(true);
    expect(redirectUriAcceptable("http://exemple.fr/cb")).toBe(false);
    expect(redirectUriAcceptable("https://exemple.fr/cb#x")).toBe(false);
    expect(redirectUriAcceptable("pas une url")).toBe(false);
  });

  it("enregistrement dynamique → client signé relisible, demande d'autorisation vérifiée", () => {
    const r = enregistrerClient({ redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], client_name: "Claude" }, SECRET, T);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const challenge = createHash("sha256").update("v".repeat(43)).digest("base64url");
    const ok = lireDemandeAutorisation({ client_id: r.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback", state: "s1", code_challenge: challenge, code_challenge_method: "S256", response_type: "code" }, SECRET);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.demande.client.name).toBe("Claude");
    const mauvaiseUri = lireDemandeAutorisation({ client_id: r.client_id, redirect_uri: "https://pirate.fr/cb", code_challenge: challenge, code_challenge_method: "S256" }, SECRET);
    expect(mauvaiseUri.ok).toBe(false);
    const sansPkce = lireDemandeAutorisation({ client_id: r.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback" }, SECRET);
    expect(sansPkce.ok).toBe(false);
    expect(lireDemandeAutorisation({ client_id: "faux" }, SECRET).ok).toBe(false);
    expect(enregistrerClient({ redirect_uris: [] }, SECRET, T).ok).toBe(false);
    expect(enregistrerClient({ redirect_uris: ["http://exemple.fr"] }, SECRET, T).ok).toBe(false);
  });

  it("URL de retour avec code et state", () => {
    expect(urlRetour("https://claude.ai/cb?x=1", { code: "abc", state: "s", error: undefined })).toBe("https://claude.ai/cb?x=1&code=abc&state=s");
  });
});
