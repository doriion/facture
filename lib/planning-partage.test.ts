import { describe, expect, it } from "vitest";

import { chantierDuJour, COULEURS_DEMANDE, couleurProposee, creneauDesHoraires, demandePlanningSchema, demiJournees, estEmail, horairesDuJour, libelleCreneau, journeeParDefaut, joursPlanning, plagesOccupees } from "./planning-partage";

const occ = (date: string, debut: string | null, fin: string | null, date_end = date) => ({
  date_start: date,
  date_end,
  heure_debut: debut,
  heure_fin: fin,
  libelle: "MARTIN Paul · 12 rue des Lilas",
});

describe("plagesOccupees", () => {
  it("fusionne les rendez-vous qui se touchent ou se chevauchent", () => {
    expect(
      plagesOccupees("2026-12-11", [
        occ("2026-12-11", "08:30:00", "10:45:00"),
        occ("2026-12-11", "08:30:00", "12:15:00"),
        occ("2026-12-11", "13:30:00", "15:00:00"),
      ]),
    ).toEqual([
      { debut: "08:30", fin: "12:15" },
      { debut: "13:30", fin: "15:00" },
    ]);
  });
  it("sans heure de fin : une heure ; sans heure ou sur plusieurs jours : journée entière", () => {
    expect(plagesOccupees("2026-12-11", [occ("2026-12-11", "09:00:00", null)])).toEqual([{ debut: "09:00", fin: "10:00" }]);
    expect(plagesOccupees("2026-12-11", [occ("2026-12-11", null, null)])).toBeNull();
    expect(plagesOccupees("2026-12-15", [occ("2026-12-14", "08:00:00", "17:00:00", "2026-12-16")])).toBeNull();
  });
});

describe("joursPlanning", () => {
  const jours = joursPlanning({
    depuis: "2026-12-21", // lundi
    jours: 7,
    occupations: [occ("2026-12-21", "08:00:00", "19:00:00"), occ("2026-12-22", "13:30:00", "16:45:00")],
    demandes: ["2026-12-23", "2026-12-22"],
  });
  it("ne garde que les jours travaillés", () => {
    expect(jours.map((j) => j.date)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
  });
  it("occupé dès le premier rendez-vous, demandé, libre, férié", () => {
    expect(jours.map((j) => j.etat)).toEqual(["occupe", "occupe", "demande", "libre", "ferie"]);
    expect(jours[1]!.plages).toEqual([{ debut: "13:30", fin: "16:45" }]);
  });
  it("ne laisse passer aucun libellé de rendez-vous", () => {
    expect(JSON.stringify(jours)).not.toContain("MARTIN");
  });
  it("suit les jours travaillés de l'artisan", () => {
    const samedi = joursPlanning({
      depuis: "2026-12-12",
      jours: 2,
      occupations: [],
      demandes: [],
      horaires: { jours: [6], matin: { debut: "09:00", fin: "12:00" }, apres_midi: null },
    });
    expect(samedi).toEqual([{ date: "2026-12-12", etat: "libre", plages: [], libres: ["journee", "matin"] }]);
  });
  it("un jour pris le matin se réserve l'après-midi, et inversement ; à cheval, occupé", () => {
    const j = joursPlanning({
      depuis: "2026-12-21",
      jours: 4,
      occupations: [occ("2026-12-21", "08:00:00", "11:00:00"), occ("2026-12-22", "15:00:00", "17:00:00"), occ("2026-12-23", "11:00:00", "15:00:00")],
      demandes: [],
    });
    expect(j.map((x) => [x.etat, x.libres ?? null])).toEqual([
      ["libre", ["apres_midi"]],
      ["libre", ["matin"]],
      ["occupe", null],
      ["libre", ["journee", "matin", "apres_midi"]],
    ]);
    expect(j[0]!.plages).toEqual([{ debut: "08:00", fin: "11:00" }]);
  });
  it("une demande en attente le matin laisse l'après-midi ; les deux moitiés demandées = demandé", () => {
    const j = joursPlanning({
      depuis: "2026-12-21",
      jours: 2,
      occupations: [],
      demandes: [
        { date: "2026-12-21", debut: "08:00:00", fin: "12:00:00" },
        { date: "2026-12-22", debut: "08:00:00", fin: "12:00:00" },
        { date: "2026-12-22", debut: "14:00:00", fin: "18:00:00" },
      ],
    });
    expect(j.map((x) => [x.etat, x.libres ?? null])).toEqual([
      ["libre", ["apres_midi"]],
      ["demande", null],
    ]);
  });
});

describe("journeeParDefaut", () => {
  it("du début du matin à la fin de l'après-midi", () => {
    expect(journeeParDefaut()).toEqual({ debut: "08:00", fin: "18:00" });
    expect(journeeParDefaut({ jours: [1], matin: null, apres_midi: { debut: "13:00", fin: "17:00" } })).toEqual({ debut: "13:00", fin: "17:00" });
  });
});

describe("demandePlanningSchema", () => {
  const base = { jours: ["2026-12-23"], debut: "08:30", fin: "17:00", nom: "Brice" };
  it("accepte une demande complète ou minimale", () => {
    expect(demandePlanningSchema.safeParse(base).success).toBe(true);
    expect(demandePlanningSchema.safeParse({ ...base, contact: "06 00 00 00 00", message: "Pose bi-split" }).success).toBe(true);
  });
  it("refuse sans jour, sans nom, ou avec des heures inversées", () => {
    expect(demandePlanningSchema.safeParse({ ...base, jours: [] }).success).toBe(false);
    expect(demandePlanningSchema.safeParse({ ...base, nom: " " }).success).toBe(false);
    expect(demandePlanningSchema.safeParse({ ...base, debut: "17:00", fin: "08:00" }).success).toBe(false);
    expect(demandePlanningSchema.safeParse({ ...base, jours: Array(16).fill("2026-12-23") }).success).toBe(false);
  });
  it("horaires propres à un jour : matin ou après-midi, heures dans l'ordre", () => {
    const avec = { ...base, jours: ["2026-12-23", "2026-12-24"], horaires: { "2026-12-24": { debut: "08:30", fin: "12:00" } } };
    const parsed = demandePlanningSchema.safeParse(avec);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(horairesDuJour(parsed.data, "2026-12-23")).toEqual({ debut: "08:30", fin: "17:00" });
      expect(horairesDuJour(parsed.data, "2026-12-24")).toEqual({ debut: "08:30", fin: "12:00" });
    }
    expect(demandePlanningSchema.safeParse({ ...avec, horaires: { "2026-12-24": { debut: "14:00", fin: "12:00" } } }).success).toBe(false);
  });
});

describe("chantierDuJour", () => {
  it("un chantier propre à un jour, les autres jours gardent celui de la demande", () => {
    const parsed = demandePlanningSchema.safeParse({
      jours: ["2026-12-23", "2026-12-24"],
      debut: "08:00",
      fin: "18:00",
      nom: "Brice",
      chantier: "Pose bi-split",
      adresse: "12 rue des Alpes",
      chantiers: { "2026-12-24": { chantier: " Dépannage ", adresse: "" } },
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(chantierDuJour(parsed.data, "2026-12-23")).toEqual({ chantier: "Pose bi-split", adresse: "12 rue des Alpes" });
    expect(chantierDuJour(parsed.data, "2026-12-24")).toEqual({ chantier: "Dépannage", adresse: null });
    expect(chantierDuJour({ chantier: "", adresse: "" }, "2026-12-23")).toEqual({ chantier: null, adresse: null });
  });
});

describe("libelleCreneau", () => {
  const c = demiJournees();
  it("nomme la journée, le matin, l'après-midi, sinon les heures", () => {
    expect(libelleCreneau(c.journee, c)).toBe("toute la journée");
    expect(libelleCreneau({ debut: `${c.matin!.debut}:00`, fin: `${c.matin!.fin}:00` }, c)).toBe("le matin");
    expect(libelleCreneau(c.apres_midi!, c)).toBe("l'après-midi");
    expect(libelleCreneau({ debut: "09:30", fin: "11:00" }, c)).toBe("9 h 30 – 11 h");
    expect(creneauDesHoraires(c.matin!, c)).toBe("matin");
    expect(creneauDesHoraires({ debut: "09:30", fin: "11:00" }, c)).toBe("journee");
  });
});

describe("couleur, chantier, adresse", () => {
  const base = { jours: ["2026-12-23"], debut: "08:30", fin: "17:00", nom: "Brice" };
  it("accepte une couleur de la palette, un chantier et une adresse", () => {
    const r = demandePlanningSchema.safeParse({ ...base, couleur: COULEURS_DEMANDE[2]!.hex.toUpperCase(), chantier: "Pose bi-split", adresse: "12 rue des Alpes, Meylan" });
    expect(r.success).toBe(true);
    expect(r.success && r.data.couleur).toBe(COULEURS_DEMANDE[2]!.hex);
  });
  it("refuse une couleur qui n'est pas un #rrggbb, ou un chantier trop long", () => {
    expect(demandePlanningSchema.safeParse({ ...base, couleur: "rouge" }).success).toBe(false);
    expect(demandePlanningSchema.safeParse({ ...base, chantier: "x".repeat(201) }).success).toBe(false);
    expect(demandePlanningSchema.safeParse({ ...base, couleur: "" }).success).toBe(true);
  });
  it("la palette est faite de #rrggbb distincts", () => {
    const hex = COULEURS_DEMANDE.map((c) => c.hex);
    expect(new Set(hex).size).toBe(hex.length);
    for (const h of hex) expect(h).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("demiJournees / estEmail", () => {
  it("reprend les horaires de l'artisan, journée du début du matin à la fin de l'après-midi", () => {
    expect(demiJournees()).toEqual({ journee: { debut: "08:00", fin: "18:00" }, matin: { debut: "08:00", fin: "12:00" }, apres_midi: { debut: "14:00", fin: "18:00" } });
    expect(demiJournees({ jours: [1], matin: null, apres_midi: { debut: "13:00", fin: "17:00" } }).matin).toBeNull();
  });
  it("reconnaît une adresse e-mail, pas un téléphone", () => {
    expect(estEmail("brice@example.com")).toBe(true);
    expect(estEmail(" 06 12 34 56 78 ")).toBe(false);
    expect(estEmail(null)).toBe(false);
  });
});

describe("couleurProposee", () => {
  it("propose la première couleur que personne en attente n'utilise", () => {
    expect(couleurProposee([])).toBe(COULEURS_DEMANDE[0]!.hex);
    expect(couleurProposee([COULEURS_DEMANDE[0]!.hex, COULEURS_DEMANDE[1]!.hex.toUpperCase(), null])).toBe(COULEURS_DEMANDE[2]!.hex);
  });
  it("toutes prises : la première ; une couleur choisie est toujours gardée", () => {
    expect(couleurProposee(COULEURS_DEMANDE.map((c) => c.hex))).toBe(COULEURS_DEMANDE[0]!.hex);
    expect(couleurProposee([], " #DB2777 ")).toBe("#db2777");
    expect(couleurProposee([], "rouge")).toBe(COULEURS_DEMANDE[0]!.hex);
  });
});
