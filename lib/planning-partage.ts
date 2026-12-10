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

/** Nombre de jours montrés sur le lien public, à partir de demain. */
export const HORIZON_PLANNING_JOURS = 120;
/** Jours au plus dans un envoi du formulaire. */
export const MAX_JOURS_PAR_DEMANDE = 15;
/** Demandes en attente au plus : au-delà, le lien n'en accepte plus. */
export const MAX_DEMANDES_EN_ATTENTE = 60;

export type EtatJour = "libre" | "occupe" | "demande" | "ferie";

export type JourPlanning = {
  date: string;
  etat: EtatJour;
  /** Heures prises, fusionnées ; vide = journée entière (ou jour libre). */
  plages: Array<{ debut: string; fin: string }>;
};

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

/**
 * Jours travaillés d'une période avec leur état. Un jour qui porte le
 * moindre rendez-vous est « occupé » : seuls les jours entièrement
 * vides se réservent.
 */
export function joursPlanning(args: {
  depuis: string;
  jours: number;
  occupations: Occupation[];
  /** Dates déjà demandées (en attente de réponse). */
  demandes: string[];
  horaires?: HorairesVisites;
}): JourPlanning[] {
  const horaires = args.horaires ?? horairesParDefaut();
  const demandes = new Set(args.demandes);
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
    if (pris) {
      resultat.push({ date: d, etat: "occupe", plages: plagesOccupees(d, args.occupations) ?? [] });
    } else {
      resultat.push({ date: d, etat: demandes.has(d) ? "demande" : "libre", plages: [] });
    }
  }
  return resultat;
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
    debut: z.string().regex(HEURE_RE, "Heure de début invalide."),
    fin: z.string().regex(HEURE_RE, "Heure de fin invalide."),
    nom: z.string().trim().min(2, "Indiquez votre nom ou votre société.").max(80),
    contact: z.string().trim().max(120).optional().or(z.literal("")),
    message: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .refine((d) => d.debut < d.fin, { message: "L'heure de fin doit suivre l'heure de début." });
export type DemandePlanning = z.infer<typeof demandePlanningSchema>;
