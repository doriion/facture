import "server-only";

import type { JobDef, ContexteJob } from "@/lib/cron/jobs";
import type { ResultatTache } from "@/lib/cron/journal";
import { clientCorrespondant, donneurCorrespondant } from "@/lib/rattachement-auto";

/**
 * Chaque jour : les rendez-vous sans fiche client dont le texte désigne
 * une fiche sans ambiguïté (nom complet ou téléphone) lui sont
 * rattachés ; ceux dont le texte porte le repère de planning d'un
 * donneur d'ordre (« (NAT + ») passent sur son relevé. Rien n'est
 * deviné au doute (lib/rattachement-auto). Interne : aucun e-mail,
 * aucun client concerné.
 */
export const jobRattachementAuto: JobDef = {
  tache: "rattachement-auto",
  concerneLesClients: false,
  estActive: () => true,
  doitTournerAujourdhui: () => true,
  executer: async (ctx) => executerRattachement(ctx),
};

async function executerRattachement({ service, userId, dryRun }: ContexteJob): Promise<ResultatTache> {
  const { data: fiches, error: erreurFiches } = await service
    .from("clients")
    .select("id, nom, raison_sociale, telephone, est_donneur_ordre, marqueur_planning")
    .eq("user_id", userId);
  if (erreurFiches) return { statut: "erreur", details: `Lecture des clients impossible : ${erreurFiches.message}` };
  const clients = fiches ?? [];
  const donneurs = clients.filter((c) => c.est_donneur_ordre && (c.marqueur_planning ?? "").trim());

  const { data: sansClient } = await service
    .from("interventions")
    .select("id, description")
    .eq("user_id", userId)
    .is("client_id", null)
    .is("supprime_le", null)
    .neq("type", "indisponibilite")
    .limit(500);
  let clientsRattaches = 0;
  for (const it of sansClient ?? []) {
    const c = clientCorrespondant(it.description, clients);
    if (!c) continue;
    if (!dryRun) {
      const { error } = await service.from("interventions").update({ client_id: c.id }).eq("id", it.id).eq("user_id", userId).is("client_id", null);
      if (error) continue;
    }
    clientsRattaches += 1;
  }

  let donneursRattaches = 0;
  if (donneurs.length > 0) {
    const { data: sansDonneur } = await service
      .from("interventions")
      .select("id, description")
      .eq("user_id", userId)
      .is("donneur_ordre_id", null)
      .is("facture_id", null)
      .is("supprime_le", null)
      .limit(500);
    for (const it of sansDonneur ?? []) {
      const d = donneurCorrespondant(it.description, donneurs);
      if (!d) continue;
      if (!dryRun) {
        const { error } = await service.from("interventions").update({ donneur_ordre_id: d.id }).eq("id", it.id).eq("user_id", userId).is("donneur_ordre_id", null);
        if (error) continue;
      }
      donneursRattaches += 1;
    }
  }

  if (clientsRattaches === 0 && donneursRattaches === 0) return { statut: "succes", details: "Rien à rattacher." };
  return {
    statut: "succes",
    details: `${dryRun ? "SIMULATION : " : ""}${clientsRattaches} rendez-vous rattaché(s) à une fiche client, ${donneursRattaches} à un donneur d'ordre.`,
  };
}
