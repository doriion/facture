import { describe, expect, it } from "vitest";

import { AFFICHAGE_DEFAUT, affichageValide, attributsAffichage, CLE_AFFICHAGE, scriptAppliquerAffichage } from "./affichage";

describe("réglages d'affichage", () => {
  it("lecture défensive : JSON, objet, valeurs inconnues, rien", () => {
    expect(affichageValide('{"taille":"grand","contraste":"fort"}')).toEqual({ taille: "grand", contraste: "fort" });
    expect(affichageValide({ taille: "tres-grand" })).toEqual({ taille: "tres-grand", contraste: "normal" });
    expect(affichageValide({ taille: "enorme", contraste: "x" })).toEqual(AFFICHAGE_DEFAUT);
    expect(affichageValide("pas du json")).toEqual(AFFICHAGE_DEFAUT);
    expect(affichageValide(null)).toEqual(AFFICHAGE_DEFAUT);
  });
  it("attributs : rien en réglage normal, sinon posés", () => {
    expect(attributsAffichage(AFFICHAGE_DEFAUT)).toEqual({ "data-taille": null, "data-contraste": null });
    expect(attributsAffichage({ taille: "grand", contraste: "fort" })).toEqual({ "data-taille": "grand", "data-contraste": "fort" });
  });
  it("le script du <head> lit la bonne clé et pose les attributs sans jamais lever", () => {
    const s = scriptAppliquerAffichage();
    expect(s).toContain(CLE_AFFICHAGE);
    expect(s).toContain("data-taille");
    expect(s).toContain("data-contraste");
    expect(s).toContain("catch(e){}");
  });
});
