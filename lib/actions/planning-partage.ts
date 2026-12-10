"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis } from "@/lib/dates";
import { formatDateFr } from "@/lib/format";
import { baseUrlPublique } from "@/lib/url-publique";
import { libelleJour } from "@/lib/agenda-vues";
import { heureLisible } from "@/lib/visite-entretien";
import { demiJournees, estEmail, libelleCreneau } from "@/lib/planning-partage";
import { normaliserHoraires } from "@/lib/horaires-visites";
import { normaliserCouleur } from "@/lib/agenda-colors";
import { completerRattachement } from "@/lib/rattachement-serveur";
import { buildReponsePlanningEmail, isEmailConfigured, sendEmail, signatureDepuisProfil } from "@/lib/email";

type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type DemandeEnAttente = {
  id: string;
  lot_id: string;
  date_jour: string;
  heure_debut: string;
  heure_fin: string;
  demandeur_nom: string;
  demandeur_contact: string | null;
  message: string | null;
  couleur: string | null;
  chantier: string | null;
  adresse: string | null;
  created_at: string;
};

/** Adresse complète du lien de planning partagé (null = désactivé). */
export async function getLienPlanning(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profil_entreprise").select("planning_token").eq("user_id", user.id).maybeSingle();
  return data?.planning_token ? `${await baseUrlPublique()}/planning/${data.planning_token}` : null;
}

/**
 * Active le lien de planning partagé (ou le remplace : l'ancien cesse
 * alors de fonctionner) et renvoie son adresse.
 */
export async function activerLienPlanningAction(regenerer = false): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };
  const { data: profil } = await supabase.from("profil_entreprise").select("planning_token").eq("user_id", user.id).maybeSingle();
  if (!profil) return { ok: false, error: "Enregistrez d'abord votre profil (Paramètres)." };
  let token = profil.planning_token;
  if (!token || regenerer) {
    token = randomBytes(32).toString("base64url");
    const { error } = await supabase.from("profil_entreprise").update({ planning_token: token }).eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/parametres");
  }
  return { ok: true, data: `${await baseUrlPublique()}/planning/${token}` };
}

/** Désactive le lien : plus personne ne voit le planning ni n'envoie de demande. */
export async function desactiverLienPlanningAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };
  const { error } = await supabase.from("profil_entreprise").update({ planning_token: null }).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/parametres");
  return { ok: true, data: undefined };
}

/** Demandes reçues par le lien, en attente de réponse (à partir d'aujourd'hui). */
export async function listDemandesPlanning(): Promise<DemandeEnAttente[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("demandes_planning")
    .select("id, lot_id, date_jour, heure_debut, heure_fin, demandeur_nom, demandeur_contact, message, couleur, chantier, adresse, created_at")
    .eq("user_id", user.id)
    .eq("statut", "en_attente")
    .gte("date_jour", aujourdhuiParis())
    .order("date_jour")
    .limit(100);
  return data ?? [];
}

const idsSchema = z.array(z.string().uuid()).min(1).max(60);

/**
 * Réponse à des demandes : acceptées, elles deviennent des rendez-vous
 * de l'agenda (le jour passe « occupé » sur le lien), dans la couleur
 * choisie par le demandeur, rattachés à sa fiche quand elle existe ;
 * refusées, le jour redevient libre. Dans les deux cas, la personne est
 * prévenue par e-mail si elle en a laissé un.
 */
export async function repondreDemandesPlanningAction(
  ids: string[],
  reponse: "acceptee" | "refusee",
): Promise<ActionResult<number>> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, error: "Demande invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  // Revendication : une demande déjà traitée (autre appareil) n'est pas reprise.
  const { data: demandes, error } = await supabase
    .from("demandes_planning")
    .update({ statut: reponse, traitee_le: new Date().toISOString() })
    .in("id", parsed.data)
    .eq("user_id", user.id)
    .eq("statut", "en_attente")
    .select("id, lot_id, date_jour, heure_debut, heure_fin, demandeur_nom, demandeur_contact, message, couleur, chantier, adresse, created_at");
  if (error) return { ok: false, error: error.message };

  if (reponse === "acceptee") {
    for (const d of demandes ?? []) {
      // Même forme que les rendez-vous saisis à la main : « Nom — travaux »,
      // puis l'adresse à la ligne (lue par l'itinéraire et le rattachement).
      const description = [[d.demandeur_nom, d.chantier || d.message].filter(Boolean).join(" — "), d.adresse, d.chantier ? d.message : null]
        .filter(Boolean)
        .join("\n");
      const rattache = await completerRattachement(supabase, { client_id: null, donneur_ordre_id: null, description: `${description}\n${d.demandeur_contact ?? ""}` });
      const { data: intervention, error: erreurRdv } = await supabase
        .from("interventions")
        .insert({
          user_id: user.id,
          client_id: rattache.client_id ?? null,
          donneur_ordre_id: rattache.donneur_ordre_id ?? null,
          date_intervention: d.date_jour,
          heure_debut: d.heure_debut,
          heure_fin: d.heure_fin,
          type: "autre",
          description,
          notes: [
            `Demande reçue par le lien de planning le ${formatDateFr(d.created_at.slice(0, 10))}.`,
            d.demandeur_contact ? `Contact : ${d.demandeur_contact}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
          a_facturer: true,
        })
        .select("id")
        .single();
      if (erreurRdv || !intervention) {
        // Le rendez-vous n'a pas pu être créé : la demande revient en attente.
        await supabase.from("demandes_planning").update({ statut: "en_attente", traitee_le: null }).eq("id", d.id).eq("user_id", user.id);
        return { ok: false, error: erreurRdv?.message ?? "Rendez-vous non créé." };
      }
      await supabase.from("demandes_planning").update({ intervention_id: intervention.id }).eq("id", d.id).eq("user_id", user.id);
      // La couleur choisie par le demandeur devient celle du rendez-vous.
      const hex = normaliserCouleur(d.couleur);
      if (hex) {
        await supabase
          .from("agenda_couleurs_evenements")
          .upsert({ user_id: user.id, evenement_cle: `intervention:${intervention.id}`, couleur: hex, updated_at: new Date().toISOString() }, { onConflict: "user_id,evenement_cle" });
      }
    }
  }
  await prevenirDemandeur(supabase, user.id, demandes ?? [], reponse);
  revalidatePath("/agenda");
  return { ok: true, data: demandes?.length ?? 0 };
}

/**
 * Réponse à tout un envoi (lot) encore en attente — depuis les boutons
 * de la notification, où l'on ne connaît que l'identifiant du lot.
 */
export async function repondreLotPlanningAction(lotId: string, reponse: "acceptee" | "refusee"): Promise<ActionResult<number>> {
  if (!z.string().uuid().safeParse(lotId).success) return { ok: false, error: "Demande invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };
  const { data } = await supabase.from("demandes_planning").select("id").eq("user_id", user.id).eq("lot_id", lotId).eq("statut", "en_attente").limit(60);
  const ids = (data ?? []).map((d) => d.id);
  if (ids.length === 0) return { ok: false, error: "Cette demande a déjà reçu une réponse." };
  return repondreDemandesPlanningAction(ids, reponse);
}

type DemandeTraitee = Pick<DemandeEnAttente, "lot_id" | "date_jour" | "heure_debut" | "heure_fin" | "demandeur_nom" | "demandeur_contact" | "chantier" | "adresse">;

/**
 * Un e-mail par lot au demandeur qui a laissé une adresse : les jours
 * acceptés (ou refusés), les horaires, qui appeler. Un envoi qui échoue
 * ne remet pas la réponse en cause.
 */
async function prevenirDemandeur(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  demandes: DemandeTraitee[],
  reponse: "acceptee" | "refusee",
): Promise<void> {
  const avecEmail = demandes.filter((d) => estEmail(d.demandeur_contact));
  if (avecEmail.length === 0 || !isEmailConfigured()) return;
  try {
    const { data: profil } = await supabase.from("profil_entreprise").select("*").eq("user_id", userId).maybeSingle();
    const artisanNom = profil?.nom_commercial || [profil?.prenom, profil?.nom].filter(Boolean).join(" ") || "Votre artisan";
    const lien = profil?.planning_token ? `${await baseUrlPublique()}/planning/${profil.planning_token}` : await baseUrlPublique();
    const lots = new Map<string, DemandeTraitee[]>();
    for (const d of avecEmail) lots.set(d.lot_id, [...(lots.get(d.lot_id) ?? []), d]);
    for (const lot of lots.values()) {
      const premier = lot[0]!;
      const creneaux = demiJournees(normaliserHoraires(profil?.horaires_visites));
      const libelles = lot.map((d) => libelleCreneau({ debut: d.heure_debut, fin: d.heure_fin }, creneaux));
      const memeCreneau = libelles.every((l) => l === libelles[0]);
      const memeChantier = lot.every((d) => d.chantier === premier.chantier && d.adresse === premier.adresse);
      const email = buildReponsePlanningEmail({
        acceptee: reponse === "acceptee",
        demandeurNom: premier.demandeur_nom,
        artisanNom,
        artisanTelephone: profil?.telephone ?? null,
        joursTexte: lot.map((d, i) => {
          const lieu = memeChantier ? "" : [d.chantier, d.adresse].filter(Boolean).join(", ");
          return `${libelleJour(d.date_jour)}${memeCreneau ? "" : ` (${libelles[i]})`}${lieu ? ` — ${lieu}` : ""}`;
        }),
        plage: memeCreneau ? `${libelles[0]} (${heureLisible(premier.heure_debut)} – ${heureLisible(premier.heure_fin)})` : "selon le jour",
        chantier: memeChantier ? premier.chantier : null,
        lienPlanning: lien,
        signature: signatureDepuisProfil(profil, artisanNom),
      });
      await sendEmail({
        to: premier.demandeur_contact!.trim(),
        subject: email.subject,
        html: email.html,
        text: email.text,
        replyTo: profil?.email_pro ?? undefined,
        fromName: artisanNom,
      });
    }
  } catch (e) {
    console.error("Planning partagé — réponse au demandeur non envoyée :", e);
  }
}
