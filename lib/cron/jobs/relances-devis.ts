import "server-only";

import { randomBytes } from "node:crypto";

import type { JobDef, ContexteJob } from "@/lib/cron/jobs";
import type { ResultatTache } from "@/lib/cron/journal";
import { devisARelancerAuto, type DevisRelancable } from "@/lib/relances-devis-auto";
import { buildRelanceDevisEmail, isEmailConfigured, sendEmail, signatureDepuisProfil } from "@/lib/email";
import { expirationLienDevis } from "@/lib/devis-public";
import { baseUrlPublique } from "@/lib/url-publique";
import { formatDateFr, formatEuros } from "@/lib/format";

/**
 * Relance automatique des devis sans réponse — même interrupteur que les
 * relances d'impayés, soumise au mode simulation. Sélection pure dans
 * lib/relances-devis-auto (J+7 après le dernier contact, deux relances au
 * plus). Même e-mail que la relance manuelle, avec le lien de signature
 * en ligne (renouvelé s'il a expiré) ; pas de PDF joint : le client l'a
 * déjà, et il est consultable depuis le lien.
 */
export const jobRelancesDevis: JobDef = {
  tache: "relances-devis",
  concerneLesClients: true,
  estActive: (profil) => profil.auto_relances_active === true,
  doitTournerAujourdhui: () => true,
  executer: async (ctx) => executerRelancesDevis(ctx),
};

async function executerRelancesDevis({ service, userId, profil, today, dryRun }: ContexteJob): Promise<ResultatTache> {
  const { data, error } = await service
    .from("devis")
    .select("id, numero, statut, est_modele, facture_id, date_emission, date_validite, email_envoye_le, total_ht, type_activite, access_token, token_expires_at, client:clients(nom, email)")
    .eq("user_id", userId)
    .eq("statut", "envoye")
    .eq("est_modele", false)
    .is("facture_id", null);
  if (error) return { statut: "erreur", details: `Lecture des devis impossible, aucune relance : ${error.message}` };

  type Row = NonNullable<typeof data>[number] & { client: { nom: string; email: string | null } | null };
  const rows = (data ?? []) as Row[];
  const candidats: DevisRelancable[] = rows.map((d) => ({
    id: d.id,
    numero: d.numero,
    statut: d.statut,
    est_modele: d.est_modele,
    facture_id: d.facture_id,
    date_emission: d.date_emission,
    date_validite: d.date_validite,
    email_envoye_le: d.email_envoye_le,
    client_email: d.client?.email ?? null,
    client_nom: d.client?.nom ?? null,
    total_ht: Number(d.total_ht),
  }));
  const aRelancer = devisARelancerAuto(candidats, { today });
  if (aRelancer.length === 0) return { statut: "succes", details: "Aucun devis à relancer aujourd'hui." };

  const libelles = aRelancer.map((d) => `${d.numero} (${d.client_nom ?? "client"}, ${formatEuros(d.total_ht)})`);
  if (dryRun) {
    return { statut: "succes", details: `SIMULATION : ${aRelancer.length} relance(s) de devis auraient été envoyée(s) — ${libelles.join(", ")}. Désactivez le mode simulation pour envoyer réellement.` };
  }
  if (!isEmailConfigured()) return { statut: "ignoree", details: "Envoi d'e-mail non configuré." };

  const expediteurNom = profil.nom_commercial || [profil.prenom, profil.nom].filter(Boolean).join(" ") || "Votre artisan";
  const base = await baseUrlPublique();
  const nowIso = new Date().toISOString();
  let envoyees = 0;
  const echecs: string[] = [];
  for (const d of aRelancer) {
    const row = rows.find((r) => r.id === d.id)!;
    // Lien de signature : conservé s'il vaut encore, sinon renouvelé.
    let token = row.access_token;
    if (!token || !row.token_expires_at || row.token_expires_at <= nowIso) {
      token = randomBytes(32).toString("base64url");
      const { error: e } = await service
        .from("devis")
        .update({ access_token: token, token_expires_at: expirationLienDevis(row.date_validite, nowIso) })
        .eq("id", d.id)
        .eq("user_id", userId);
      if (e) token = null;
    }
    const email = buildRelanceDevisEmail({
      numero: d.numero,
      clientNom: d.client_nom ?? "Madame, Monsieur",
      expediteurNom,
      totalText: formatEuros(d.total_ht),
      dateText: formatDateFr(d.date_emission),
      validiteText: d.date_validite ? formatDateFr(d.date_validite) : undefined,
      natureActivite: row.type_activite,
      lienSignature: token ? `${base}/d/${token}` : null,
      signature: signatureDepuisProfil(profil, expediteurNom),
    });
    const envoi = await sendEmail({ to: d.client_email!, subject: email.subject, html: email.html, text: email.text, replyTo: profil.email_pro ?? undefined, fromName: expediteurNom });
    if (!envoi.ok) {
      echecs.push(`${d.numero} : ${envoi.error}`);
      continue;
    }
    // Dernier contact = maintenant : espace la relance suivante.
    await service.from("devis").update({ email_envoye_le: nowIso }).eq("id", d.id).eq("user_id", userId);
    envoyees += 1;
  }
  return {
    statut: echecs.length > 0 && envoyees === 0 ? "erreur" : "succes",
    details: `${envoyees} relance(s) de devis envoyée(s) — ${libelles.join(", ")}${echecs.length ? ` · échecs : ${echecs.join(" ; ")}` : ""}`,
  };
}
