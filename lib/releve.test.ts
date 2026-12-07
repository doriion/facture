import { describe, expect, it } from "vitest";

import { designationReleve, intitulePeriode, libelleMois, regrouperParMois, totalReleve } from "./releve";

describe("relevé au donneur d'ordre", () => {
  it("libellé d'une ligne : type, date, nom et adresse", () => {
    expect(designationReleve({ id: "1", date_intervention: "2026-11-12", heure_debut: null, type: "entretien", description: "GAMOT (NAT + BRICE)\n45 rue des Alpes GRENOBLE", client_nom: null })).toBe(
      "Entretien du 12/11/2026 — GAMOT (NAT + BRICE), 45 rue des Alpes GRENOBLE",
    );
    expect(designationReleve({ id: "2", date_intervention: "2026-11-13", heure_debut: null, type: "entretien", description: "12 rue Haute\nVIZILLE", client_nom: "Dupont" })).toBe(
      "Entretien du 13/11/2026 — Dupont, 12 rue Haute, VIZILLE",
    );
    expect(designationReleve({ id: "3", date_intervention: "2026-11-14", heure_debut: null, type: "depannage", description: null, client_nom: null })).toBe("Dépannage du 14/11/2026");
  });

  it("regroupement par mois, récents d'abord, dates croissantes dedans", () => {
    const g = regrouperParMois([{ date_intervention: "2026-11-20" }, { date_intervention: "2026-12-02" }, { date_intervention: "2026-11-03" }]);
    expect(g.map((x) => x.mois)).toEqual(["2026-12", "2026-11"]);
    expect(g[1]!.items.map((i) => i.date_intervention)).toEqual(["2026-11-03", "2026-11-20"]);
  });

  it("intitulé de période et mois en français", () => {
    expect(libelleMois("2026-11")).toBe("novembre 2026");
    expect(intitulePeriode(["2026-11-20", "2026-11-03"])).toBe("Relevé des interventions de novembre 2026");
    expect(intitulePeriode(["2026-11-28", "2026-10-28"])).toBe("Relevé des interventions du 28/10/2026 au 28/11/2026");
    expect(intitulePeriode([])).toBe("Relevé des interventions");
  });

  it("total des lignes retenues", () => {
    expect(totalReleve([{ prix_unitaire_ht: 45.5, retenue: true }, { prix_unitaire_ht: 45.5, retenue: false }, { prix_unitaire_ht: 0.1, retenue: true }])).toBe(45.6);
  });
});
