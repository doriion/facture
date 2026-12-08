"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { motifIlike } from "@/lib/postgrest";
import { clientSchema, type ClientFormValues } from "@/lib/validations/client";
import { stripSpaces } from "@/lib/format";
import type { Database } from "@/types/database";

type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

type Client = Database["public"]["Tables"]["clients"]["Row"];

/**
 * Liste des clients avec recherche optionnelle (sur nom, ville, email).
 */
/** Id + nom seulement : pour les sélecteurs (agenda), sans charger les fiches. */
export async function listClientsLegers(): Promise<Array<{ id: string; nom: string }>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clients")
    .select("id, nom")
    .order("nom", { ascending: true });
  return data ?? [];
}

/** Sociétés donneuses d'ordre (tournées facturées au mois par relevé). */
export async function listDonneursOrdre(): Promise<Array<{ id: string; nom: string }>> {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("id, nom").eq("est_donneur_ordre", true).order("nom");
  return data ?? [];
}

/**
 * Nouveau donneur d'ordre en un geste (nom seul) : société, SIRET à
 * compléter plus tard sur sa fiche.
 */
export async function creerDonneurOrdreAction(nom: string): Promise<ActionResult<{ id: string; nom: string }>> {
  const propre = nom.trim().slice(0, 150);
  if (!propre) return { ok: false, error: "Le nom est obligatoire." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };
  const { data, error } = await supabase
    .from("clients")
    .insert({ user_id: user.id, nom: propre, type: "professionnel", est_donneur_ordre: true, pays: "France" })
    .select("id, nom")
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Création impossible." };
  revalidatePath("/clients");
  return { ok: true, data };
}

export async function listClients(params?: { search?: string; type?: string }) {
  const supabase = await createClient();
  let query = supabase
    .from("clients")
    .select("*")
    .order("nom", { ascending: true });

  if (params?.search) {
    const s = motifIlike(params.search);
    query = query.or(
      `nom.ilike.${s},ville.ilike.${s},email.ilike.${s},raison_sociale.ilike.${s}`,
    );
  }
  if (params?.type && params.type !== "tous") {
    query = query.eq("type", params.type);
  }

  const { data } = await query;
  return data ?? [];
}

/**
 * Récupère un client par id, ainsi que les compteurs de factures et devis
 * pour la page de détail.
 */
export type InterventionClient = {
  id: string;
  date_intervention: string;
  date_fin: string | null;
  type: string;
  description: string | null;
  equipement_marque: string | null;
  equipement_modele: string | null;
  equipement_num_serie: string | null;
  fluide_frigo_type: string | null;
  fluide_frigo_kg_ajoute: number | null;
  fluide_frigo_kg_recupere: number | null;
  facture: { id: string; numero: string } | null;
};

export type EntretienClient = {
  id: string;
  intitule: string | null;
  equipement: string | null;
  prochaine_visite: string | null;
  statut: string;
};

export type ContratClient = {
  id: string;
  numero: string | null;
  statut: string;
  signed_at: string | null;
};

export async function getClient(id: string): Promise<{
  client: Client | null;
  factures: Database["public"]["Tables"]["factures"]["Row"][];
  devis: Database["public"]["Tables"]["devis"]["Row"][];
  /** Interventions chez ce client (corbeille exclue), les plus récentes d'abord. */
  interventions: InterventionClient[];
  /** Échéancier d'entretien (contrats_maintenance). */
  entretiens: EntretienClient[];
  /** Contrats d'entretien signés en ligne. */
  contrats: ContratClient[];
}> {
  const supabase = await createClient();
  const [
    { data: client },
    { data: factures },
    { data: devis },
    { data: interventions },
    { data: entretiens },
    { data: contrats },
  ] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("factures")
      .select("*")
      .eq("client_id", id)
      .order("date_emission", { ascending: false }),
    supabase
      .from("devis")
      .select("*")
      .eq("client_id", id)
      // Les modèles gardent leur client d'origine mais ne doivent pas
      // apparaître dans l'historique du client.
      .eq("est_modele", false)
      .order("date_emission", { ascending: false }),
    supabase
      .from("interventions")
      .select(
        "id, date_intervention, date_fin, type, description, equipement_marque, equipement_modele, equipement_num_serie, fluide_frigo_type, fluide_frigo_kg_ajoute, fluide_frigo_kg_recupere, facture:factures(id, numero)",
      )
      .eq("client_id", id)
      .is("supprime_le", null)
      .order("date_intervention", { ascending: false })
      .limit(50),
    supabase
      .from("contrats_maintenance")
      .select("id, intitule, equipement, prochaine_visite, statut")
      .eq("client_id", id)
      .order("prochaine_visite", { ascending: true, nullsFirst: false }),
    supabase
      .from("contrats")
      .select("id, numero, statut, signed_at")
      .eq("client_id", id)
      .order("created_at", { ascending: false }),
  ]);

  return {
    client,
    factures: factures ?? [],
    devis: devis ?? [],
    interventions: ((interventions ?? []) as unknown as InterventionClient[]),
    entretiens: (entretiens ?? []) as EntretienClient[],
    contrats: (contrats ?? []) as ContratClient[],
  };
}

/**
 * Crée un nouveau client.
 */
export async function createClientAction(
  values: ClientFormValues,
): Promise<ActionResult<{ id: string }>> {
  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données invalides.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  const v = parsed.data;
  const { data, error } = await supabase
    .from("clients")
    .insert({
      user_id: user.id,
      nom: v.nom,
      type: v.type,
      siret: v.siret ? stripSpaces(v.siret) : null,
      raison_sociale: v.raison_sociale || null,
      adresse_ligne1: v.adresse_ligne1 || null,
      adresse_ligne2: v.adresse_ligne2 || null,
      code_postal: v.code_postal || null,
      ville: v.ville || null,
      pays: v.pays || "France",
      email: v.email || null,
      telephone: v.telephone || null,
      notes: v.notes || null,
      est_donneur_ordre: v.est_donneur_ordre ?? false,
      marqueur_planning: v.est_donneur_ordre && v.marqueur_planning ? v.marqueur_planning : null,
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/clients");
  return { ok: true, data: { id: data.id } };
}

/**
 * Met à jour un client existant.
 */
export async function updateClientAction(
  id: string,
  values: ClientFormValues,
): Promise<ActionResult> {
  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données invalides.",
    };
  }

  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase
    .from("clients")
    .update({
      nom: v.nom,
      type: v.type,
      siret: v.siret ? stripSpaces(v.siret) : null,
      raison_sociale: v.raison_sociale || null,
      adresse_ligne1: v.adresse_ligne1 || null,
      adresse_ligne2: v.adresse_ligne2 || null,
      code_postal: v.code_postal || null,
      ville: v.ville || null,
      pays: v.pays || "France",
      email: v.email || null,
      telephone: v.telephone || null,
      notes: v.notes || null,
      est_donneur_ordre: v.est_donneur_ordre ?? false,
      marqueur_planning: v.est_donneur_ordre && v.marqueur_planning ? v.marqueur_planning : null,
    })
    .eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  return { ok: true, data: undefined };
}

/**
 * Supprime un client. Échouera (FK restrict) si le client a des factures ou devis.
 */
export async function deleteClientAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", id);

  if (error) {
    // Erreur 23503 = violation de FK (le client a encore des documents)
    if (error.code === "23503") {
      return {
        ok: false,
        error:
          "Ce client a des factures ou des devis. Supprimez-les d'abord ou archivez le client.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/clients");
  return { ok: true, data: undefined };
}
