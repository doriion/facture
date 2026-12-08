import { describe, expect, it } from "vitest";

import { clientCorrespondant, donneurCorrespondant, motsDuNom } from "@/lib/rattachement-auto";

const clients = [
  { id: "c1", nom: "Creux Nicolas", telephone: "06 12 34 56 78" },
  { id: "c2", nom: "Mougin Benoît", telephone: null },
  { id: "c3", nom: "Igor", telephone: null },
  { id: "c4", nom: "Infanti", telephone: "+33698765432" },
  { id: "c5", nom: "SCI Les Scees", raison_sociale: "SCI Les Scées", telephone: null },
  { id: "c6", nom: "Dupont", telephone: null },
  { id: "c7", nom: "Dupont Marie", telephone: null },
];

describe("motsDuNom", () => {
  it("retire civilités et mots courts, sans accents", () => {
    expect(motsDuNom("Mme Hélène Le Goff")).toEqual(["helene", "goff"]);
    expect(motsDuNom("SCI Les Scees")).toEqual(["les", "scees"]);
  });
});

describe("clientCorrespondant", () => {
  it("retrouve la fiche par le nom complet, dans n'importe quel ordre", () => {
    expect(clientCorrespondant("installation mono split Nicolas CREUX", clients)).toMatchObject({ id: "c1", par: "nom" });
    expect(clientCorrespondant("Mougin Benoit (NAT + AURELIEN)\n279 Rue Calmette, 38220 Vizille", clients)).toMatchObject({ id: "c2" });
  });
  it("le téléphone l'emporte", () => {
    expect(clientCorrespondant("Changer vanne 06.98.76.54.32", clients)).toMatchObject({ id: "c4", par: "telephone" });
    expect(clientCorrespondant("Dépannage 0612345678", clients)).toMatchObject({ id: "c1", par: "telephone" });
  });
  it("un nom d'un seul mot trop court ne suffit pas", () => {
    expect(clientCorrespondant("Igor clim", clients)).toBeNull();
    expect(clientCorrespondant("Changer vanne Infanti", clients)).toMatchObject({ id: "c4" });
  });
  it("au moindre doute, rien", () => {
    expect(clientCorrespondant("Dupont chaudière", clients)).toBeNull();
    expect(clientCorrespondant("Devis Dupont Marie", clients)).toMatchObject({ id: "c7" });
    expect(clientCorrespondant("", clients)).toBeNull();
    expect(clientCorrespondant("installation mono split", clients)).toBeNull();
  });
  it("accepte la raison sociale", () => {
    expect(clientCorrespondant("Chantier SCI les Scées, chaufferie", clients)).toMatchObject({ id: "c5" });
  });
});

describe("donneurCorrespondant", () => {
  const donneurs = [
    { id: "d1", nom: "AIR ECO CLIM", marqueur_planning: "(NAT +" },
    { id: "d2", nom: "Sans repère", marqueur_planning: null },
  ];
  it("reconnaît le repère tel quel, casse et espaces indifférents", () => {
    expect(donneurCorrespondant("Mougin Benoît (nat +  AURELIEN)", donneurs)).toMatchObject({ id: "d1" });
    expect(donneurCorrespondant("Roger Galland — Pac (NAT + BRICE)", donneurs)).toMatchObject({ id: "d1" });
  });
  it("la ponctuation du repère compte", () => {
    expect(donneurCorrespondant("Nat seul chez Dupont", donneurs)).toBeNull();
    expect(donneurCorrespondant("", donneurs)).toBeNull();
  });
  it("deux repères possibles : rien", () => {
    const deux = [...donneurs, { id: "d3", nom: "Autre", marqueur_planning: "nat" }];
    expect(donneurCorrespondant("(NAT + AURELIEN)", deux)).toBeNull();
  });
});
