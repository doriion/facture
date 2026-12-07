/**
 * Petits outils PURS du connecteur Claude, testés : fenêtres de dates,
 * résolution d'une référence parmi des candidats, rendu texte compact.
 */

export function ajouterJoursYmd(ymd: string, jours: number): string {
  const [a, m, j] = ymd.split("-").map(Number);
  const d = new Date(Date.UTC(a!, m! - 1, j! + jours));
  return d.toISOString().slice(0, 10);
}

/** « du » et « au » (AAAA-MM-JJ) complétés : défaut aujourd'hui → +7 jours, « au » jamais avant « du ». */
export function plageDates(aujourdhui: string, du?: string | null, au?: string | null): { du: string; au: string } {
  const debut = du && /^\d{4}-\d{2}-\d{2}$/.test(du) ? du : aujourdhui;
  let fin = au && /^\d{4}-\d{2}-\d{2}$/.test(au) ? au : ajouterJoursYmd(debut, 7);
  if (fin < debut) fin = debut;
  return { du: debut, au: fin };
}

export type Resolution<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

/**
 * Un seul candidat correspond → lui ; plusieurs → erreur qui les
 * énumère (Claude précisera) ; aucun → erreur explicite. Une
 * correspondance EXACTE (insensible à la casse) sur le libellé l'emporte.
 */
export function resoudreUnique<T>(reference: string, candidats: T[], libelle: (c: T) => string, quoi: string): Resolution<T> {
  const ref = reference.trim().toLowerCase();
  const exacts = candidats.filter((c) => libelle(c).trim().toLowerCase() === ref);
  if (exacts.length === 1) return { ok: true, valeur: exacts[0]! };
  if (candidats.length === 1) return { ok: true, valeur: candidats[0]! };
  if (candidats.length === 0) return { ok: false, erreur: `Aucun ${quoi} ne correspond à « ${reference} ».` };
  const liste = candidats.slice(0, 8).map(libelle).join(" ; ");
  return { ok: false, erreur: `Plusieurs ${quoi}s correspondent à « ${reference} » : ${liste}. Précisez.` };
}

/** Numéro de document tel que tapé (« d-2026-0040 », « 2026-0040 », « 40 ») comparé au numéro réel. */
export function numeroCorrespond(saisi: string, numero: string): boolean {
  const s = saisi.trim().toLowerCase();
  const n = numero.trim().toLowerCase();
  if (s === n) return true;
  const sansPrefixe = n.replace(/^[a-z]+-/, "");
  if (s === sansPrefixe) return true;
  const m = /^(\d+)$/.exec(s);
  if (m) {
    const fin = /(\d+)$/.exec(n)?.[1] ?? "";
    return Number(fin) === Number(m[1]) && fin.length > 0;
  }
  return false;
}

/** JSON lisible, sans valeurs nulles ni vides pour alléger. */
export function texteJson(valeur: unknown): string {
  return JSON.stringify(valeur, (_k, v) => (v === null || v === "" || v === undefined ? undefined : v), 2);
}
