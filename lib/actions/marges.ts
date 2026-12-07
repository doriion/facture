"use server";

import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis } from "@/lib/dates";
import { computeHeuresFacturables } from "@/lib/facture-prefill";
import {
  margesParActivite,
  margesParChantier,
  margesParMois,
  totalMarges,
  type LigneMargeFacture,
  type MargeActivite,
  type MargeChantier,
  type MargeMois,
} from "@/lib/marges-agregats";

export type MargesAnnee = {
  annee: number;
  chantiers: MargeChantier[];
  mois: MargeMois[];
  /** Par type d'activité, avec la marge par heure quand les interventions rattachées ont une durée. */
  activites: MargeActivite[];
  total: Omit<MargeMois, "mois">;
};

/**
 * Marges de l'année par chantier (facture) et par mois. INTERNE : ces
 * chiffres ne figurent sur aucun document client ni lien public.
 */
export async function getMargesAnnee(annee?: number): Promise<MargesAnnee> {
  const supabase = await createClient();
  const an = annee ?? Number(aujourdhuiParis().slice(0, 4));
  const { data } = await supabase
    .from("factures_lignes")
    .select(
      "type, quantite, prix_unitaire_ht, prix_achat_ttc_unitaire, facture:factures!inner(id, numero, date_emission, statut, type_facture, type_activite, total_ht, facture_parent_id, client:clients(nom))",
    )
    .gte("facture.date_emission", `${an}-01-01`)
    .lt("facture.date_emission", `${an + 1}-01-01`);

  const chantiers = margesParChantier((data ?? []) as unknown as LigneMargeFacture[]);
  const mois = margesParMois(chantiers);

  // Heures passées : durée des interventions rattachées à chaque facture
  // (durée saisie, sinon heures de début et de fin sur une journée).
  const heuresParFacture = new Map<string, number>();
  if (chantiers.length > 0) {
    const { data: interventions } = await supabase
      .from("interventions")
      .select("facture_id, duree_minutes, heure_debut, heure_fin, date_intervention, date_fin")
      .in("facture_id", chantiers.map((c) => c.id))
      .is("supprime_le", null);
    for (const it of interventions ?? []) {
      if (!it.facture_id) continue;
      const h = computeHeuresFacturables(it);
      if (h) heuresParFacture.set(it.facture_id, (heuresParFacture.get(it.facture_id) ?? 0) + h);
    }
  }
  return { annee: an, chantiers, mois, activites: margesParActivite(chantiers, heuresParFacture), total: totalMarges(mois) };
}
