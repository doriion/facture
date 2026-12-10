/**
 * Planning partagé — logique PURE, testée dans planning-partage.test.ts :
 * état de chaque jour travaillé (libre, occupé, déjà demandé, férié)
 * montré sur le lien public, sans aucun libellé de rendez-vous, et
 * validation d'une demande de jours.
 */

import { z } from "zod";

import { ajouterJours } from "@/lib/agenda-vues";
import { estJourOuvre, type Occupation } from "@/lib/creneaux-visite";
import { getFrenchHolidays } from "@/lib/holidays-fr";
import { horairesParDefaut, type HorairesVisites } from "@/lib/horaires-visites";
import { heureLisible } from "@/lib/visite-entretien";

/** Nombre de jours montrés sur le lien public, à partir de demain : un an. */
export const HORIZON_PLANNING_JOURS = 365;
/** Jours au plus dans un envoi du formulaire. */
export const MAX_JOURS_PAR_DEMANDE = 15;
/** Demandes en attente au plus : au-delà, le lien n'en accepte plus. */
export const MAX_DEMANDES_EN_ATTENTE = 60;

/**
 * Couleurs proposées à la personne qui demande des jours : la sienne
 * colore ses jours sur le lien, puis le rendez-vous dans l'agenda.
 * Teintes franches, lisibles en texte blanc.
 */
export const COULEURS_DEMANDE: Array<{ hex: string; label: string }> = [
  { hex: "#2563eb", label: "Bleu" },
  { hex: "#059669", label: "Vert" },
  { hex: "#d97706", label: "Orange" },
  { hex: "#dc2626", label: "Rouge" },
  { hex: "#7c3aed", label: "Violet" },
  { hex: "#0891b2", label: "Turquoise" },
  { hex: "#db2777", label: "Rose" },
  { hex: "#475569", label: "Gris" },
];

/**
 * Couleur proposée à un nouveau demandeur : la première que personne
 * n'utilise parmi les demandes en attente, pour que deux personnes
 * n'aient pas la même dans l'agenda ; toutes prises, la première.
 * Une couleur déjà choisie (`choisie`) est toujours gardée.
 */
export function couleurProposee(prises: Array<string | null | undefined>, choisie?: string | null): string {
  const c = choisie?.trim().toLowerCase();
  if (c && /^#[0-9a-f]{6}$/.test(c)) return c;
  const occupees = new Set(prises.map((p) => p?.trim().toLowerCase()).filter(Boolean));
  return (COULEURS_DEMANDE.find((k) => !occupees.has(k.hex)) ?? COULEURS_DEMANDE[0]!).hex;
}

export type DemiJournees = {
  journee: { debut: string; fin: string };
  matin: { debut: string; fin: string } | null;
  apres_midi: { debut: string; fin: string } | null;
};

/** Créneaux prêts à cocher (journée, matin, après-midi), d'après les horaires de l'artisan. */
export function demiJournees(horaires: HorairesVisites = horairesParDefaut()): DemiJournees {
  return { journee: journeeParDefaut(horaires), matin: horaires.matin, apres_midi: horaires.apres_midi };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Le contact donné est une adresse e-mail (on peut y répondre par écrit). */
export function estEmail(contact: string | null | undefined): boolean {
  return !!contact && EMAIL_RE.test(contact.trim());
}

export type EtatJour = "libre" | "occupe" | "demande" | "ferie";

export type JourPlanning = {
  date: string;
  etat: EtatJour;
  /** Heures prises, fusionnées ; vide = journée entière (ou jour libre). */
  plages: Array<{ debut: string; fin: string }>;
  /**
   * Jour libre : ce qui se réserve encore. « journee » quand rien n'est
   * pris ; seulement « matin » ou « apres_midi » quand l'autre moitié
   * est prise ou déjà demandée.
   */
  libres?: Creneau[];
};

/** Une demande en attente : toute la journée (date seule) ou ses heures. */
export type DemandeEnAttentePlanning = string | { date: string; debut: string; fin: string };

/** Durée supposée d'un rendez-vous sans heure de fin. */
const DUREE_SANS_FIN_MIN = 60;

function minutes(h: string): number {
  const [hh, mm] = h.split(":").map(Number);
  return (hh ?? 0) * 60 + (mm ?? 0);
}

function hhmm(m: number): string {
  const borne = Math.min(m, 23 * 60 + 59);
  return `${String(Math.floor(borne / 60)).padStart(2, "0")}:${String(borne % 60).padStart(2, "0")}`;
}

/**
 * Heures prises d'un jour, fusionnées quand elles se touchent ou se
 * chevauchent. null = au moins un rendez-vous sans heure (ou un chantier
 * sur plusieurs jours) : la journée entière est prise.
 */
export function plagesOccupees(date: string, occupations: Occupation[]): Array<{ debut: string; fin: string }> | null {
  const duJour = occupations.filter((o) => o.date_start <= date && o.date_end >= date);
  const intervalles: Array<[number, number]> = [];
  for (const o of duJour) {
    if (!o.heure_debut || o.date_start !== o.date_end) return null;
    const debut = minutes(o.heure_debut);
    const fin = o.heure_fin ? minutes(o.heure_fin) : debut + DUREE_SANS_FIN_MIN;
    intervalles.push([debut, Math.max(fin, debut + 1)]);
  }
  intervalles.sort((a, b) => a[0] - b[0]);
  const fusion: Array<[number, number]> = [];
  for (const [d, f] of intervalles) {
    const dernier = fusion[fusion.length - 1];
    if (dernier && d <= dernier[1]) dernier[1] = Math.max(dernier[1], f);
    else fusion.push([d, f]);
  }
  return fusion.map(([d, f]) => ({ debut: hhmm(d), fin: hhmm(f) }));
}

const chevauche = (a: { debut: string; fin: string }, b: { debut: string; fin: string }) => minutes(a.debut) < minutes(b.fin) && minutes(a.fin) > minutes(b.debut);

/**
 * Jours travaillés d'une période avec leur état. Un jour vide se
 * réserve en entier ; un jour pris (ou déjà demandé) seulement le matin
 * se réserve l'après-midi, et inversement, quand l'artisan a défini ses
 * demi-journées. Un jour pris à cheval sur les deux est occupé.
 */
export function joursPlanning(args: {
  depuis: string;
  jours: number;
  occupations: Occupation[];
  /** Demandes en attente de réponse : date seule = journée entière. */
  demandes: DemandeEnAttentePlanning[];
  horaires?: HorairesVisites;
}): JourPlanning[] {
  const horaires = args.horaires ?? horairesParDefaut();
  const demandes = new Map<string, Array<{ debut: string; fin: string } | null>>();
  for (const dem of args.demandes) {
    const date = typeof dem === "string" ? dem : dem.date;
    demandes.set(date, [...(demandes.get(date) ?? []), typeof dem === "string" ? null : { debut: dem.debut.slice(0, 5), fin: dem.fin.slice(0, 5) }]);
  }
  const feries = new Map<number, Record<string, string>>();
  const resultat: JourPlanning[] = [];
  for (let i = 0, d = args.depuis; i < args.jours; i++, d = ajouterJours(d, 1)) {
    if (!estJourOuvre(d, horaires.jours)) continue;
    const annee = Number(d.slice(0, 4));
    if (!feries.has(annee)) feries.set(annee, getFrenchHolidays(annee));
    if (feries.get(annee)![d]) {
      resultat.push({ date: d, etat: "ferie", plages: [] });
      continue;
    }
    const pris = args.occupations.some((o) => o.date_start <= d && o.date_end >= d);
    const plages = pris ? plagesOccupees(d, args.occupations) : [];
    const demandesDuJour = demandes.get(d) ?? [];
    // Une moitié est libre si ni un rendez-vous ni une demande en attente ne la touche.
    const moitieLibre = (t: { debut: string; fin: string } | null) =>
      !!t && plages !== null && !plages.some((p) => chevauche(p, t)) && !demandesDuJour.some((dm) => dm === null || chevauche(dm, t));
    const matinLibre = moitieLibre(horaires.matin);
    const apremLibre = moitieLibre(horaires.apres_midi);
    const journeeLibre = !pris && demandesDuJour.length === 0;
    if (journeeLibre) {
      resultat.push({ date: d, etat: "libre", plages: [], libres: ["journee", ...(horaires.matin ? (["matin"] as Creneau[]) : []), ...(horaires.apres_midi ? (["apres_midi"] as Creneau[]) : [])] });
    } else if (matinLibre !== apremLibre && horaires.matin && horaires.apres_midi) {
      resultat.push({ date: d, etat: "libre", plages: plages ?? [], libres: [matinLibre ? "matin" : "apres_midi"] });
    } else if (pris) {
      resultat.push({ date: d, etat: "occupe", plages: plages ?? [] });
    } else {
      resultat.push({ date: d, etat: "demande", plages: [] });
    }
  }
  return resultat;
}

/** Le créneau que représentent des horaires d'après les demi-journées de l'artisan. */
export function creneauDesHoraires(h: { debut: string; fin: string }, creneaux: DemiJournees): Creneau {
  const l = libelleCreneau(h, creneaux);
  return l === "le matin" ? "matin" : l === "l'après-midi" ? "apres_midi" : "journee";
}

/** Horaires préremplis du formulaire : la journée de travail de l'artisan. */
export function journeeParDefaut(horaires: HorairesVisites = horairesParDefaut()): { debut: string; fin: string } {
  return {
    debut: horaires.matin?.debut ?? horaires.apres_midi?.debut ?? "08:00",
    fin: horaires.apres_midi?.fin ?? horaires.matin?.fin ?? "17:00",
  };
}

const HEURE_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Demande envoyée depuis le lien public. */
export const demandePlanningSchema = z
  .object({
    jours: z
      .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."))
      .min(1, "Choisissez au moins un jour.")
      .max(MAX_JOURS_PAR_DEMANDE, `Choisissez ${MAX_JOURS_PAR_DEMANDE} jours au plus par demande.`),
    /** Horaires par défaut (toute la journée) des jours sans horaires propres. */
    debut: z.string().regex(HEURE_RE, "Heure de début invalide."),
    fin: z.string().regex(HEURE_RE, "Heure de fin invalide."),
    /** Horaires propres à certains jours (matin ou après-midi), par date. */
    horaires: z
      .record(
        z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        z.object({ debut: z.string().regex(HEURE_RE, "Heure invalide."), fin: z.string().regex(HEURE_RE, "Heure invalide.") }),
      )
      .optional(),
    nom: z.string().trim().min(2, "Indiquez votre nom ou votre société.").max(80),
    contact: z.string().trim().max(120).optional().or(z.literal("")),
    message: z.string().trim().max(500).optional().or(z.literal("")),
    /** Couleur choisie (#rrggbb), celle du rendez-vous dans l'agenda. */
    couleur: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^#[0-9a-f]{6}$/, "Couleur invalide.")
      .optional()
      .or(z.literal("")),
    chantier: z.string().trim().max(200, "Décrivez le chantier en 200 caractères au plus.").optional().or(z.literal("")),
    adresse: z.string().trim().max(200, "Adresse trop longue.").optional().or(z.literal("")),
    /** Chantier propre à certains jours (travaux, adresse), par date ; les autres jours gardent chantier/adresse. */
    chantiers: z
      .record(
        z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        z.object({
          chantier: z.string().trim().max(200, "Décrivez le chantier en 200 caractères au plus.").optional().or(z.literal("")),
          adresse: z.string().trim().max(200, "Adresse trop longue.").optional().or(z.literal("")),
        }),
      )
      .optional(),
  })
  .refine((d) => d.debut < d.fin && Object.values(d.horaires ?? {}).every((h) => h.debut < h.fin), {
    message: "L'heure de fin doit suivre l'heure de début.",
  });
export type DemandePlanning = z.infer<typeof demandePlanningSchema>;

export type Creneau = "journee" | "matin" | "apres_midi";

/** Chantier (travaux, adresse) d'un jour demandé : le sien, sinon celui de la demande ; null quand rien n'est dit. */
export function chantierDuJour(demande: Pick<DemandePlanning, "chantier" | "adresse" | "chantiers">, date: string): { chantier: string | null; adresse: string | null } {
  const propre = demande.chantiers?.[date];
  const chantier = (propre ? propre.chantier : demande.chantier)?.trim() || null;
  const adresse = (propre ? propre.adresse : demande.adresse)?.trim() || null;
  return { chantier, adresse };
}

/** Horaires (HH:MM) d'un jour demandé : les siens, sinon ceux de la demande. */
export function horairesDuJour(demande: Pick<DemandePlanning, "debut" | "fin" | "horaires">, date: string): { debut: string; fin: string } {
  return demande.horaires?.[date] ?? { debut: demande.debut, fin: demande.fin };
}

/**
 * Nom d'un créneau d'après les horaires de l'artisan : « toute la
 * journée », « le matin », « l'après-midi », sinon les heures.
 */
export function libelleCreneau(h: { debut: string; fin: string }, creneaux: DemiJournees): string {
  const debut = h.debut.slice(0, 5);
  const fin = h.fin.slice(0, 5);
  const egal = (c: { debut: string; fin: string } | null) => !!c && c.debut.slice(0, 5) === debut && c.fin.slice(0, 5) === fin;
  if (egal(creneaux.journee)) return "toute la journée";
  if (egal(creneaux.matin)) return "le matin";
  if (egal(creneaux.apres_midi)) return "l'après-midi";
  return `${heureLisible(debut)} – ${heureLisible(fin)}`;
}
