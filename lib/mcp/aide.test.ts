import { describe, expect, it } from "vitest";

import { ajouterJoursYmd, numeroCorrespond, plageDates, resoudreUnique, texteJson } from "./aide";

describe("aide du connecteur Claude", () => {
  it("plage de dates : défaut une semaine, bornes remises dans l'ordre", () => {
    expect(plageDates("2026-12-07")).toEqual({ du: "2026-12-07", au: "2026-12-14" });
    expect(plageDates("2026-12-07", "2026-12-10")).toEqual({ du: "2026-12-10", au: "2026-12-17" });
    expect(plageDates("2026-12-07", "2026-12-10", "2026-12-08")).toEqual({ du: "2026-12-10", au: "2026-12-10" });
    expect(plageDates("2026-12-07", "n'importe quoi", "2026-12-09")).toEqual({ du: "2026-12-07", au: "2026-12-09" });
    expect(ajouterJoursYmd("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("résolution d'une référence : exact d'abord, sinon unique, sinon on demande", () => {
    const clients = [{ nom: "Dupont" }, { nom: "Dupont Marie" }, { nom: "Martin" }];
    const l = (c: { nom: string }) => c.nom;
    expect(resoudreUnique("dupont", clients.slice(0, 2), l, "client")).toEqual({ ok: true, valeur: { nom: "Dupont" } });
    expect(resoudreUnique("mart", [clients[2]!], l, "client")).toEqual({ ok: true, valeur: { nom: "Martin" } });
    const plusieurs = resoudreUnique("dup", clients.slice(0, 2), l, "client");
    expect(plusieurs.ok).toBe(false);
    if (!plusieurs.ok) expect(plusieurs.erreur).toContain("Dupont Marie");
    expect(resoudreUnique("x", [], l, "client")).toEqual({ ok: false, erreur: "Aucun client ne correspond à « x »." });
  });

  it("numéro de document tolérant", () => {
    expect(numeroCorrespond("D-2026-0040", "D-2026-0040")).toBe(true);
    expect(numeroCorrespond("d-2026-0040", "D-2026-0040")).toBe(true);
    expect(numeroCorrespond("2026-0040", "D-2026-0040")).toBe(true);
    expect(numeroCorrespond("40", "D-2026-0040")).toBe(true);
    expect(numeroCorrespond("41", "D-2026-0040")).toBe(false);
    expect(numeroCorrespond("F-2026-0040", "D-2026-0040")).toBe(false);
  });

  it("texte JSON sans vides", () => {
    expect(texteJson({ a: 1, b: null, c: "", d: "x" })).toBe('{\n  "a": 1,\n  "d": "x"\n}');
  });
});
