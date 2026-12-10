"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis } from "@/lib/dates";
import { formatDateFr } from "@/lib/format";
import { baseUrlPublique } from "@/lib/url-publique";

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
    .select("id, lot_id, date_jour, heure_debut, heure_fin, demandeur_nom, demandeur_contact, message, created_at")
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
 * de l'agenda (le jour passe « occupé » sur le lien) ; refusées, le
 * jour redevient libre.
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
    .select("id, date_jour, heure_debut, heure_fin, demandeur_nom, demandeur_contact, message, created_at");
  if (error) return { ok: false, error: error.message };

  if (reponse === "acceptee") {
    for (const d of demandes ?? []) {
      const { data: intervention, error: erreurRdv } = await supabase
        .from("interventions")
        .insert({
          user_id: user.id,
          date_intervention: d.date_jour,
          heure_debut: d.heure_debut,
          heure_fin: d.heure_fin,
          type: "autre",
          description: [d.demandeur_nom, d.message].filter(Boolean).join(" — "),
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
    }
  }
  revalidatePath("/agenda");
  return { ok: true, data: demandes?.length ?? 0 };
}
