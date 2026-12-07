import "server-only";

import type { JobDef, ContexteJob } from "@/lib/cron/jobs";
import type { ResultatTache } from "@/lib/cron/journal";
import { libelleMois } from "@/lib/releve";

/**
 * Début de mois : pour chaque donneur d'ordre qui a des interventions
 * des mois précédents pas encore relevées, une tâche « Préparer le
 * relevé … » est posée (une seule par donneur et par mois, retrouvée
 * par son titre). E-mail à l'artisan seulement : hors mode simulation.
 * Tourne les trois premiers jours du mois pour rattraper un cron manqué.
 */
export const jobReleveMensuel: JobDef = {
  tache: "releve-mensuel",
  concerneLesClients: false,
  estActive: () => true,
  doitTournerAujourdhui: (today) => Number(today.slice(8, 10)) <= 3,
  executer: async (ctx) => executerReleveMensuel(ctx),
};

export function moisPrecedent(today: string): string {
  const [a, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(a!, m! - 2, 1));
  return d.toISOString().slice(0, 7);
}

async function executerReleveMensuel({ service, userId, today }: ContexteJob): Promise<ResultatTache> {
  const debutMois = `${today.slice(0, 7)}-01`;
  const { data: interventions, error } = await service
    .from("interventions")
    .select("donneur_ordre_id")
    .eq("user_id", userId)
    .not("donneur_ordre_id", "is", null)
    .is("facture_id", null)
    .is("supprime_le", null)
    .eq("a_facturer", true)
    .lt("date_intervention", debutMois);
  if (error) return { statut: "erreur", details: `Lecture impossible : ${error.message}` };

  const parDonneur = new Map<string, number>();
  for (const it of interventions ?? []) {
    if (it.donneur_ordre_id) parDonneur.set(it.donneur_ordre_id, (parDonneur.get(it.donneur_ordre_id) ?? 0) + 1);
  }
  if (parDonneur.size === 0) return { statut: "succes", details: "Aucune intervention en attente de relevé." };

  const { data: donneurs } = await service.from("clients").select("id, nom").in("id", [...parDonneur.keys()]).eq("user_id", userId);
  const mois = libelleMois(moisPrecedent(today));
  let creees = 0;
  const details: string[] = [];
  for (const d of donneurs ?? []) {
    const nb = parDonneur.get(d.id) ?? 0;
    const titre = `Préparer le relevé ${d.nom} de ${mois} (${nb} intervention${nb > 1 ? "s" : ""})`;
    const prefixe = `Préparer le relevé ${d.nom} de ${mois}`;
    const { data: existante } = await service.from("taches").select("id").eq("user_id", userId).eq("fait", false).ilike("titre", `${prefixe.replace(/[%_\\]/g, (c) => `\\${c}`)}%`).limit(1);
    if (existante && existante.length > 0) {
      details.push(`${d.nom} : tâche déjà posée`);
      continue;
    }
    const { error: e } = await service.from("taches").insert({
      user_id: userId,
      titre,
      notes: `Factures → Relevé donneur d'ordre : /factures/releve?donneur=${d.id}. Cochez les interventions, vérifiez le prix, créez la facture puis envoyez-la.`,
      date_echeance: today,
      priorite: "urgente",
      client_id: d.id,
    });
    if (e) details.push(`${d.nom} : ${e.message}`);
    else {
      creees += 1;
      details.push(`${d.nom} : ${nb} intervention(s)`);
    }
  }
  return { statut: "succes", details: `${creees} tâche(s) « Préparer le relevé » posée(s) — ${details.join(" ; ")}` };
}
