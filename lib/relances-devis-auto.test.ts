import { describe, expect, it } from "vitest";

import { devisARelancerAuto, type DevisRelancable } from "./relances-devis-auto";

const base: DevisRelancable = {
  id: "1", numero: "D-1", statut: "envoye", est_modele: false, facture_id: null,
  date_emission: "2026-12-01", date_validite: "2026-12-31", email_envoye_le: "2026-12-01T10:00:00Z",
  client_email: "c@exemple.fr", client_nom: "Client", total_ht: 100,
};

describe("relance automatique des devis", () => {
  it("relance à J+7 sans réponse, pas avant", () => {
    expect(devisARelancerAuto([base], { today: "2026-12-07" })).toHaveLength(0);
    expect(devisARelancerAuto([base], { today: "2026-12-08" })).toHaveLength(1);
  });
  it("après une relance (email_envoye_le mis à jour), la suivante attend encore 7 jours", () => {
    const relance = { ...base, email_envoye_le: "2026-12-08T09:00:00Z" };
    expect(devisARelancerAuto([relance], { today: "2026-12-12" })).toHaveLength(0);
    expect(devisARelancerAuto([relance], { today: "2026-12-15" })).toHaveLength(1);
  });
  it("laisse tranquille passé 21 jours, un devis expiré, converti, accepté, modèle ou sans e-mail", () => {
    expect(devisARelancerAuto([{ ...base, email_envoye_le: "2026-12-15T09:00:00Z" }], { today: "2026-12-23" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, date_validite: "2026-12-05" }], { today: "2026-12-10" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, facture_id: "f" }], { today: "2026-12-10" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, statut: "accepte" }], { today: "2026-12-10" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, est_modele: true }], { today: "2026-12-10" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, client_email: null }], { today: "2026-12-10" })).toHaveLength(0);
    expect(devisARelancerAuto([{ ...base, email_envoye_le: null }], { today: "2026-12-10" })).toHaveLength(0);
  });
  it("réglages : délai et âge maximal", () => {
    expect(devisARelancerAuto([base], { today: "2026-12-05", delaiJours: 3 })).toHaveLength(1);
    expect(devisARelancerAuto([base], { today: "2026-12-10", maxJoursDepuisEmission: 5 })).toHaveLength(0);
  });
});
