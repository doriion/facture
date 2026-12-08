import { describe, expect, it } from "vitest";

import { DELAI_SANS_REPONSE_JOURS, devisAPasserSansReponse, estAClasser } from "@/lib/devis-classement";

const base = { est_modele: false, facture_id: null, signature_client_url: null, retour_signe_url: null };

describe("devisAPasserSansReponse", () => {
  it("prend les envoyés périmés depuis plus du délai, et rien d'autre", () => {
    const today = "2026-12-08";
    const devis = [
      { id: "vieux", statut: "envoye", date_validite: "2026-11-20", ...base },
      { id: "recent", statut: "envoye", date_validite: "2026-12-01", ...base },
      { id: "valide", statut: "envoye", date_validite: "2026-12-20", ...base },
      { id: "accepte", statut: "accepte", date_validite: "2026-10-01", ...base },
      { id: "signe", statut: "envoye", date_validite: "2026-10-01", ...base, signature_client_url: "x" },
      { id: "retour", statut: "envoye", date_validite: "2026-10-01", ...base, retour_signe_url: "x" },
      { id: "modele", statut: "envoye", date_validite: "2026-10-01", ...base, est_modele: true },
      { id: "facture", statut: "envoye", date_validite: "2026-10-01", ...base, facture_id: "f" },
      { id: "sans_validite", statut: "envoye", date_validite: null, ...base },
    ];
    expect(devisAPasserSansReponse(devis, today).map((d) => d.id)).toEqual(["vieux"]);
  });
  it("la limite est exclusive : juste à la fin du délai, pas encore", () => {
    const d = { id: "x", statut: "envoye", date_validite: "2026-11-28", ...base };
    expect(devisAPasserSansReponse([d], "2026-12-08")).toEqual([]);
    expect(devisAPasserSansReponse([d], "2026-12-09")).toEqual([d]);
    expect(DELAI_SANS_REPONSE_JOURS).toBe(10);
  });
});

describe("estAClasser", () => {
  it("expiré ou sans réponse", () => {
    expect(estAClasser("expire")).toBe(true);
    expect(estAClasser("sans_reponse")).toBe(true);
    expect(estAClasser("envoye")).toBe(false);
  });
});
