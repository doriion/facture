import "server-only";

import type { JobDef, ContexteJob } from "@/lib/cron/jobs";
import type { ResultatTache } from "@/lib/cron/journal";
import { devisAPasserSansReponse } from "@/lib/devis-classement";

/**
 * Chaque jour : les devis envoyés dont la validité est dépassée depuis
 * plus de DELAI_SANS_REPONSE_JOURS passent « sans réponse ». Ils ne
 * pèsent plus comme des devis en cours ; l'écran « Devis à classer »
 * permet de dire ce qu'ils sont devenus. Un devis signé, converti ou
 * modèle n'est jamais touché. Interne : aucun e-mail.
 */
export const jobDevisSansReponse: JobDef = {
  tache: "devis-sans-reponse",
  concerneLesClients: false,
  estActive: () => true,
  doitTournerAujourdhui: () => true,
  executer: async (ctx) => executerClassement(ctx),
};

async function executerClassement({ service, userId, today, dryRun }: ContexteJob): Promise<ResultatTache> {
  const { data, error } = await service
    .from("devis")
    .select("id, numero, statut, est_modele, facture_id, date_validite, signature_client_url, retour_signe_url")
    .eq("user_id", userId)
    .eq("statut", "envoye")
    .eq("est_modele", false);
  if (error) return { statut: "erreur", details: `Lecture des devis impossible : ${error.message}` };
  const aClasser = devisAPasserSansReponse(data ?? [], today);
  if (aClasser.length === 0) return { statut: "succes", details: "Aucun devis à classer sans réponse." };
  const numeros = aClasser.map((d) => d.numero).join(", ");
  if (dryRun) return { statut: "succes", details: `SIMULATION : ${aClasser.length} devis passeraient « sans réponse » — ${numeros}.` };
  let nb = 0;
  for (const d of aClasser) {
    const { error: e } = await service.from("devis").update({ statut: "sans_reponse" }).eq("id", d.id).eq("user_id", userId).eq("statut", "envoye");
    if (!e) nb += 1;
  }
  return { statut: "succes", details: `${nb} devis classé(s) « sans réponse » — ${numeros}.` };
}
