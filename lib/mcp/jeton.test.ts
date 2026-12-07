import { describe, expect, it } from "vitest";

import { jetonDepuisRequete, jetonDerive, jetonsEgaux } from "./jeton";

describe("jeton du connecteur Claude", () => {
  it("l'empreinte dérivée est stable, courte et ne révèle pas le secret", () => {
    const j = jetonDerive("cle-service-tres-secrete");
    expect(j).toBe(jetonDerive("cle-service-tres-secrete"));
    expect(j).toHaveLength(43);
    expect(j).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(j).not.toContain("secrete");
    expect(jetonDerive("autre")).not.toBe(j);
  });

  it("comparaison stricte, jamais vraie sur un jeton manquant", () => {
    expect(jetonsEgaux("abc", "abc")).toBe(true);
    expect(jetonsEgaux("abc", "abd")).toBe(false);
    expect(jetonsEgaux("abc", "abcd")).toBe(false);
    expect(jetonsEgaux("", "")).toBe(false);
    expect(jetonsEgaux(null, "abc")).toBe(false);
    expect(jetonsEgaux("abc", undefined)).toBe(false);
  });

  it("le jeton vient du chemin, sinon de l'en-tête Bearer", () => {
    const sans = new Headers();
    const avec = new Headers({ authorization: "Bearer tok-entete" });
    expect(jetonDepuisRequete(sans, "tok-chemin")).toBe("tok-chemin");
    expect(jetonDepuisRequete(avec, "tok-chemin")).toBe("tok-chemin");
    expect(jetonDepuisRequete(avec)).toBe("tok-entete");
    expect(jetonDepuisRequete(sans)).toBeNull();
    expect(jetonDepuisRequete(new Headers({ authorization: "Basic xyz" }))).toBeNull();
  });
});
