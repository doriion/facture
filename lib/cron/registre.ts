import "server-only";

import type { JobDef } from "@/lib/cron/jobs";
import { jobSauvegarde } from "@/lib/cron/jobs/sauvegarde";
import { jobRelances } from "@/lib/cron/jobs/relances";
import { jobRappels } from "@/lib/cron/jobs/rappels";
import { jobReconduction } from "@/lib/cron/jobs/reconduction";
import { jobChatel } from "@/lib/cron/jobs/chatel";
import { jobEmailTaches } from "@/lib/cron/jobs/taches";
import { jobVisitesSuivi } from "@/lib/cron/jobs/visites-suivi";
import { jobRecapMatin } from "@/lib/cron/jobs/recap-matin";
import { jobRelancesDevis } from "@/lib/cron/jobs/relances-devis";
import { jobReleveMensuel } from "@/lib/cron/jobs/releve-mensuel";
import { jobRattachementAuto } from "@/lib/cron/jobs/rattachement-auto";
import { jobDevisSansReponse } from "@/lib/cron/jobs/devis-sans-reponse";

/**
 * Registre des tâches orchestrées par /api/cron/quotidien (UN SEUL
 * cron Vercel — le plan Hobby limite à 2 crons quotidiens ; chaque job
 * garde sa propre cadence via doitTournerAujourdhui).
 */
export const JOBS: JobDef[] = [
  jobSauvegarde,
  // Rangement d'abord : fiches rattachées et devis classés avant que les
  // relances, les tâches et le récap ne comptent ce qui reste.
  jobRattachementAuto,
  jobDevisSansReponse,
  jobRelances,
  jobRelancesDevis,
  jobRappels,
  // Relances / alertes / rappel de la veille : après les propositions du jour.
  jobVisitesSuivi,
  // ORDRE IMPORTANT : la reconduction avance les échéances échues
  // AVANT que l'avis loi Chatel ne calcule sa fenêtre — sinon un
  // contrat au terme dépassé resterait invisible pour l'avis suivant.
  jobReconduction,
  jobChatel,
  // Début de mois : tâche « Préparer le relevé » par donneur d'ordre,
  // avant l'e-mail des tâches et le récap qui la reprennent.
  jobReleveMensuel,
  jobEmailTaches,
  // Récap du matin en dernier : il compte ce que les jobs du jour ont
  // laissé à faire.
  jobRecapMatin,
];
