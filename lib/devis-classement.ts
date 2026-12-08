/**
 * Classement des devis restés sans suite — logique PURE, testée dans
 * devis-classement.test.ts.
 *
 * Un devis envoyé dont la validité est dépassée s'affiche « Expiré » ;
 * s'il reste ainsi DELAI_SANS_REPONSE_JOURS de plus, il passe en
 * « sans réponse » (statut stocké) : il ne pèse plus comme un devis en
 * cours, et l'écran « Devis à classer » propose de dire ce qu'il est
 * devenu — signé en vrai, refusé, à refaire.
 */

import { ajouterJours } from "@/lib/agenda-vues";

/** Jours après la fin de validité avant de classer « sans réponse ». */
export const DELAI_SANS_REPONSE_JOURS = 10;

export type DevisClassable = {
  id: string;
  statut: string;
  est_modele: boolean;
  facture_id: string | null;
  date_validite: string | null;
  signature_client_url?: string | null;
  retour_signe_url?: string | null;
};

/** Statuts affichés qui attendent un classement. */
export const STATUTS_A_CLASSER = ["expire", "sans_reponse"] as const;

export function estAClasser(statutAffichage: string): boolean {
  return (STATUTS_A_CLASSER as readonly string[]).includes(statutAffichage);
}

/**
 * Devis « envoyé » dont la validité est dépassée depuis plus de
 * DELAI_SANS_REPONSE_JOURS : à passer « sans réponse ». Un devis signé
 * ou converti n'est jamais touché, un modèle non plus.
 */
export function devisAPasserSansReponse<T extends DevisClassable>(devis: T[], today: string, delaiJours = DELAI_SANS_REPONSE_JOURS): T[] {
  const limite = ajouterJours(today, -delaiJours);
  return devis.filter(
    (d) =>
      d.statut === "envoye" &&
      !d.est_modele &&
      !d.facture_id &&
      !d.signature_client_url &&
      !d.retour_signe_url &&
      !!d.date_validite &&
      d.date_validite < limite,
  );
}
