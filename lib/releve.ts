/**
 * Relevé mensuel au donneur d'ordre — logique PURE, testée. Les
 * interventions faites pour une société (ex. Air Eco Clim) ne se
 * facturent pas une par une : elles partent en une facture au donneur
 * d'ordre, une ligne par intervention. Ici : le libellé de chaque ligne,
 * le regroupement par mois et l'intitulé de la période.
 */

import { formatDateFr } from "@/lib/format";
import { LABELS_TYPE_INTERVENTION } from "@/lib/validations/intervention";

export type InterventionReleve = {
  id: string;
  date_intervention: string;
  heure_debut: string | null;
  type: string;
  description: string | null;
  client_nom: string | null;
};

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « novembre 2026 » pour « 2026-11 ». */
export function libelleMois(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return `${MOIS[(m ?? 1) - 1] ?? ym} ${a ?? ""}`.trim();
}

/** « Entretien du 12/11/2026 — GAMOT (NAT + BRICE), 45 rue des Alpes » : type, date, puis nom et adresse (première et deuxième ligne du descriptif, ou le client rattaché). */
export function designationReleve(it: InterventionReleve): string {
  const type = LABELS_TYPE_INTERVENTION[it.type as keyof typeof LABELS_TYPE_INTERVENTION] ?? it.type;
  const lignes = (it.description ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const qui = it.client_nom?.trim() || lignes[0] || "";
  const ou = it.client_nom?.trim() ? lignes.slice(0, 2).filter((l) => l !== qui).join(", ") : lignes.slice(1, 3).join(", ");
  const detail = [qui, ou].filter(Boolean).join(", ");
  return `${type} du ${formatDateFr(it.date_intervention)}${detail ? ` — ${detail}` : ""}`;
}

/** Interventions regroupées par mois (AAAA-MM), mois le plus récent d'abord, interventions par date croissante. */
export function regrouperParMois<T extends { date_intervention: string }>(items: T[]): Array<{ mois: string; items: T[] }> {
  const m = new Map<string, T[]>();
  for (const it of [...items].sort((a, b) => a.date_intervention.localeCompare(b.date_intervention))) {
    const cle = it.date_intervention.slice(0, 7);
    m.set(cle, [...(m.get(cle) ?? []), it]);
  }
  return [...m.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([mois, items]) => ({ mois, items }));
}

/** « Relevé des interventions de novembre 2026 » ou « … du 28/10/2026 au 12/11/2026 ». */
export function intitulePeriode(dates: string[]): string {
  const tri = [...dates].sort();
  const debut = tri[0];
  const fin = tri[tri.length - 1];
  if (!debut || !fin) return "Relevé des interventions";
  if (debut.slice(0, 7) === fin.slice(0, 7)) return `Relevé des interventions de ${libelleMois(debut.slice(0, 7))}`;
  return `Relevé des interventions du ${formatDateFr(debut)} au ${formatDateFr(fin)}`;
}

/** Total HT des lignes retenues, arrondi au centime. */
export function totalReleve(lignes: Array<{ prix_unitaire_ht: number; retenue: boolean }>): number {
  return Math.round(lignes.filter((l) => l.retenue).reduce((s, l) => s + (Number.isFinite(l.prix_unitaire_ht) ? l.prix_unitaire_ht : 0), 0) * 100) / 100;
}
