/**
 * Relance automatique des devis sans réponse — sélection PURE, testée.
 *
 * Un devis « envoyé », encore valable, dont le dernier contact (envoi
 * ou relance, `email_envoye_le`) date d'au moins N jours, est relancé.
 * Chaque relance met à jour `email_envoye_le`, ce qui espace la suivante
 * d'autant. Pour ne jamais harceler : plus de relance passé un certain
 * âge du devis (deux relances au plus avec les réglages par défaut :
 * J+7 et J+14 sur un devis valable 30 jours), ni sans e-mail client.
 */

export type DevisRelancable = {
  id: string;
  numero: string;
  statut: string;
  est_modele: boolean;
  facture_id: string | null;
  date_emission: string;
  date_validite: string | null;
  email_envoye_le: string | null;
  client_email: string | null;
  client_nom: string | null;
  total_ht: number;
};

export type OptionsRelanceDevis = {
  today: string;
  /** Jours sans réponse avant relance (défaut 7). */
  delaiJours?: number;
  /** Au-delà de cet âge (jours depuis l'émission), on laisse tranquille (défaut 21). */
  maxJoursDepuisEmission?: number;
};

function joursEntre(ymdOuIso: string, today: string): number {
  const d = new Date(ymdOuIso.length === 10 ? `${ymdOuIso}T12:00:00Z` : ymdOuIso);
  const t = new Date(`${today}T12:00:00Z`);
  return Math.floor((t.getTime() - d.getTime()) / 86_400_000);
}

export function devisARelancerAuto(devis: DevisRelancable[], opts: OptionsRelanceDevis): DevisRelancable[] {
  const delai = opts.delaiJours ?? 7;
  const maxAge = opts.maxJoursDepuisEmission ?? 21;
  return devis.filter((d) => {
    if (d.statut !== "envoye" || d.est_modele || d.facture_id) return false;
    if (!d.client_email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.client_email)) return false;
    if (d.date_validite && d.date_validite < opts.today) return false;
    if (!d.email_envoye_le) return false;
    if (joursEntre(d.email_envoye_le, opts.today) < delai) return false;
    if (joursEntre(d.date_emission, opts.today) > maxAge) return false;
    return true;
  });
}
