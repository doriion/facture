"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { completerPrixAchatCatalogue, completerPrixAchatLignes } from "@/lib/catalogue-sync";
import { expirationLienDevis } from "@/lib/devis-public";
import { MODELE_DEVIS_COMPLET } from "@/lib/devis-modele";
import { motifIlike } from "@/lib/postgrest";
import { aujourdhuiParis } from "@/lib/dates";
import { ajouterJours } from "@/lib/agenda-vues";
import { figerEmetteurDocument } from "@/lib/actions/emetteur-helpers";
import { remplacerLignesDocument } from "@/lib/actions/lignes-helpers";
import {
  conversionDevisAutorisee,
  motifVerrouDevis,
  transitionDevisAutorisee, devisSigne, MOTIF_DEVIS_MODELE, MOTIF_DEVIS_CONVERTI, MOTIF_DEVIS_SIGNE } from "@/lib/devis-transitions";
import { normaliserNomModele, trierModeles } from "@/lib/modeles-devis";
import {
  devisSchema,
  statutAffichageDevis,
  type DevisFormValues,
} from "@/lib/validations/devis";
import { computeTotalHt } from "@/lib/validations/facture";
import type { Database, Json } from "@/types/database";

type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

type Devis = Database["public"]["Tables"]["devis"]["Row"];
type Ligne = Database["public"]["Tables"]["devis_lignes"]["Row"];

/**
 * Liste des devis avec filtres + calcul du statut affiché (expiré).
 * Les modèles (est_modele = true) sont toujours exclus : ils ont leur
 * propre liste (listModelesDevis) et ne comptent dans aucune stat.
 */
export async function listDevis(params?: {
  search?: string;
  statut?: string;
  type?: string;
  client_id?: string;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("devis")
    .select("*, client:clients(id, nom, type)")
    .eq("est_modele", false)
    .order("date_emission", { ascending: false })
    .order("numero", { ascending: false });

  if (params?.search) {
    const s = motifIlike(params.search);
    query = query.or(`numero.ilike.${s},notes.ilike.${s}`);
  }
  // « expire » n'est jamais stocké : c'est un devis envoyé dont la
  // validité est dépassée. Sans ce cas particulier, le filtre
  // « Expiré » ne renvoyait jamais rien, et le filtre « Envoyé »
  // ramenait aussi des devis affichés « Expiré ».
  const aujourdhui = aujourdhuiParis();
  if (params?.statut && params.statut !== "tous") {
    if (params.statut === "expire") {
      query = query.eq("statut", "envoye").lt("date_validite", aujourdhui);
    } else if (params.statut === "envoye") {
      query = query.eq("statut", "envoye").gte("date_validite", aujourdhui);
    } else {
      query = query.eq("statut", params.statut);
    }
  }
  if (params?.type && params.type !== "tous") {
    query = query.eq("type_activite", params.type);
  }
  if (params?.client_id) {
    query = query.eq("client_id", params.client_id);
  }

  const { data } = await query;
  const result = (data ?? []).map((d) => ({
    ...d,
    statut_affichage: statutAffichageDevis(d.statut, d.date_validite),
  }));
  return result;
}

/**
 * Liste des devis marqués comme modèles, triés par nom (les modèles pas
 * encore nommés en dernier), pour la section « Mes modèles » et le menu
 * « Nouveau depuis un modèle ».
 */
export async function listModelesDevis() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("devis")
    .select(
      "id, numero, nom_modele, statut, type_activite, total_ht, notes, updated_at",
    )
    .eq("est_modele", true);
  return trierModeles(data ?? []);
}

/**
 * Marque / démarque un devis comme modèle réutilisable. Réversible et
 * sans effet sur le contenu : le devis garde son numéro et ses lignes,
 * il est simplement déplacé entre la liste normale et la section
 * Modèles (exclu des stats et compteurs quand est_modele = true).
 *
 * À l'enregistrement, le modèle reçoit un nom lisible (« Pose
 * monosplit ») ; au retrait, le nom est effacé — un devis normal n'en
 * porte pas.
 */
export async function setDevisModeleAction(
  id: string,
  estModele: boolean,
  nom?: string,
): Promise<ActionResult> {
  let nomModele: string | null = null;
  if (estModele) {
    const r = normaliserNomModele(nom);
    if (!r.ok) return { ok: false, error: r.error };
    nomModele = r.nom;
  }

  const supabase = await createClient();
  const { data: existant } = await supabase
    .from("devis")
    .select("signature_client_url, retour_signe_url, facture_id")
    .eq("id", id)
    .maybeSingle();
  if (!existant) return { ok: false, error: "Devis introuvable." };

  // Un devis signé ou converti est un document engageant : il ne peut
  // pas être rangé dans les modèles (où il sortirait des statistiques).
  const verrou = motifVerrouDevis({
    signee: devisSigne(existant),
    convertie: !!existant.facture_id,
  });
  if (verrou) return { ok: false, error: verrou };

  const { error } = await supabase
    .from("devis")
    .update({ est_modele: estModele, nom_modele: nomModele })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  revalidatePath(`/devis/${id}`);
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

/**
 * Renomme un modèle existant. Ne touche à rien d'autre : ni numéro,
 * ni lignes, ni statut. Refusé sur un devis qui n'est pas un modèle.
 */
export async function renommerModeleDevisAction(
  id: string,
  nom: string,
): Promise<ActionResult<{ nom: string }>> {
  const r = normaliserNomModele(nom);
  if (!r.ok) return { ok: false, error: r.error };

  const supabase = await createClient();
  // `.eq("est_modele", true)` + `.select` : le renommage n'atteint qu'un
  // modèle — un devis normal (ou retiré des modèles entre-temps) n'est
  // pas modifié et l'appelant en est informé.
  const { data: modifie, error } = await supabase
    .from("devis")
    .update({ nom_modele: r.nom })
    .eq("id", id)
    .eq("est_modele", true)
    .select("id");
  if (error) return { ok: false, error: error.message };
  if (!modifie || modifie.length === 0) {
    return { ok: false, error: "Ce devis n'est pas (ou plus) un modèle." };
  }
  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  revalidatePath(`/devis/${id}`);
  return { ok: true, data: { nom: r.nom } };
}

/**
 * Récupère un devis complet avec lignes + client + profil entreprise.
 */
export type AutreDevisClient = { id: string; numero: string; total_ht: number; statut: string; date_emission: string };

/**
 * Les autres devis du même client qui peuvent partir dans le MÊME
 * e-mail que celui-ci : pas de modèle, ni refusés, ni expirés, ni déjà
 * facturés. Les plus récents d'abord.
 */
export async function listAutresDevisClient(devisId: string, clientId: string): Promise<AutreDevisClient[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("devis")
    .select("id, numero, total_ht, statut, date_emission, date_validite")
    .eq("client_id", clientId)
    .eq("est_modele", false)
    .neq("id", devisId)
    .neq("statut", "refuse")
    .is("facture_id", null)
    .order("date_emission", { ascending: false })
    .order("numero", { ascending: false })
    .limit(12);
  const aujourdhui = aujourdhuiParis();
  return (data ?? [])
    .filter((d) => d.statut === "brouillon" || !d.date_validite || d.date_validite >= aujourdhui)
    .map((d) => ({ id: d.id, numero: d.numero, total_ht: Number(d.total_ht), statut: d.statut, date_emission: d.date_emission }));
}

export async function getDevis(id: string): Promise<{
  devis: Devis | null;
  lignes: Ligne[];
  client: Database["public"]["Tables"]["clients"]["Row"] | null;
  profil: Database["public"]["Tables"]["profil_entreprise"]["Row"] | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { devis: null, lignes: [], client: null, profil: null };
  }

  const [devisRes, lignesRes, profilRes] = await Promise.all([
    supabase
      .from("devis")
      .select("*, client:clients(*)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("devis_lignes")
      .select("*")
      .eq("devis_id", id)
      .order("ordre", { ascending: true }),
    supabase
      .from("profil_entreprise")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  type DevisWithClient = NonNullable<typeof devisRes.data> & {
    client: Database["public"]["Tables"]["clients"]["Row"] | null;
  };
  const raw = devisRes.data as DevisWithClient | null;
  if (!raw) {
    return { devis: null, lignes: [], client: null, profil: profilRes.data };
  }

  const { client, ...devisClean } = raw;
  return {
    devis: devisClean,
    lignes: lignesRes.data ?? [],
    client,
    profil: profilRes.data,
  };
}

/**
 * Crée un nouveau devis (brouillon par défaut). Numérotation atomique
 * via la RPC `next_document_number`.
 */
export async function createDevisAction(
  values: DevisFormValues,
): Promise<ActionResult<{ id: string; numero: string }>> {
  const parsed = devisSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données invalides.",
    };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  const { data: numero, error: numeroErr } = await supabase.rpc(
    "next_document_number",
    { p_type: "devis" },
  );
  if (numeroErr || !numero) {
    return {
      ok: false,
      error: numeroErr?.message ?? "Échec de la génération du numéro.",
    };
  }

  const total_ht = computeTotalHt(v.lignes);

  const { data: devis, error: insertErr } = await supabase
    .from("devis")
    .insert({
      user_id: user.id,
      numero,
      // Modèle figé à la création (lib/devis-modele) : v3 = simple +
      // délai d'exécution et conditions.
      pdf_template_version: MODELE_DEVIS_COMPLET,
      client_id: v.client_id,
      date_emission: v.date_emission,
      date_validite: v.date_validite,
      date_debut_travaux: v.date_debut_travaux || null,
      duree_estimee_jours: v.duree_estimee_jours,
      acompte_pct: v.acompte_pct,
      acompte_montant: v.acompte_montant,
      mode_conclusion: v.mode_conclusion ?? "etablissement",
      // Colonne historique maintenue en cohérence avec le mode.
      signe_a_domicile: (v.mode_conclusion ?? "etablissement") === "hors_etablissement",
      adresse_chantier: v.adresse_chantier || null,
      type_activite: v.type_activite,
      statut: "brouillon",
      total_ht,
      conditions: v.conditions || null,
      notes: v.notes || null,
      equipement_info: cleanedEquipement(v.equipement),
      performances_energetiques: cleanedPerformances(v.performances_energetiques),
      aides_financieres: cleanedAides(v.aides_financieres),
    })
    .select("id, numero")
    .single();

  if (insertErr || !devis) {
    return {
      ok: false,
      error: insertErr?.message ?? "Échec de la création.",
    };
  }

  // Lignes tapées à la main sans prix d'achat : repris du catalogue quand
  // la désignation y correspond (marges justes sans ressaisie).
  await completerPrixAchatLignes(supabase, v.lignes).catch(() => 0);
  const lignesPayload = v.lignes.map((l, idx) => ({
    user_id: user.id,
    devis_id: devis.id,
    ordre: idx,
    designation: l.designation,
    nature_fiscale: l.nature_fiscale ?? "bic_prestations",
    type: l.type ?? "ligne",
    quantite: l.quantite,
    prix_unitaire_ht: l.prix_unitaire_ht,
    prix_achat_ttc_unitaire: l.prix_achat_ttc_unitaire ?? null,
    fournisseur: l.fournisseur || null,
    total_ht: Math.round(l.quantite * l.prix_unitaire_ht * 100) / 100,
  }));

  const { error: lignesErr } = await supabase
    .from("devis_lignes")
    .insert(lignesPayload);

  if (lignesErr) {
    await supabase.from("devis").delete().eq("id", devis.id);
    return { ok: false, error: lignesErr.message };
  }
  // Prix d'achat saisis → articles du catalogue qui n'en ont pas (marges justes ensuite).
  await completerPrixAchatCatalogue(supabase, v.lignes).catch(() => 0);

  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  return { ok: true, data: { id: devis.id, numero: devis.numero } };
}

/**
 * Met à jour un devis existant. Refuse si le devis est lié à une facture
 * (devenu immuable une fois converti).
 */
export async function updateDevisAction(
  id: string,
  values: DevisFormValues,
): Promise<ActionResult> {
  const parsed = devisSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données invalides.",
    };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  const { data: existing } = await supabase
    .from("devis")
    .select("statut, facture_id, signature_client_url, retour_signe_url")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { ok: false, error: "Devis introuvable." };

  // Verrou : un devis converti en facture, ou signé par le client, ne
  // se modifie plus — la signature porte sur ce contenu précis.
  const verrou = motifVerrouDevis({
    signee: devisSigne(existing),
    convertie: !!existing.facture_id,
  });
  if (verrou) return { ok: false, error: verrou };

  const total_ht = computeTotalHt(v.lignes);

  const { error: updateErr } = await supabase
    .from("devis")
    .update({
      client_id: v.client_id,
      date_emission: v.date_emission,
      date_validite: v.date_validite,
      date_debut_travaux: v.date_debut_travaux || null,
      duree_estimee_jours: v.duree_estimee_jours,
      acompte_pct: v.acompte_pct,
      acompte_montant: v.acompte_montant,
      mode_conclusion: v.mode_conclusion ?? "etablissement",
      signe_a_domicile: (v.mode_conclusion ?? "etablissement") === "hors_etablissement",
      adresse_chantier: v.adresse_chantier || null,
      type_activite: v.type_activite,
      total_ht,
      conditions: v.conditions || null,
      notes: v.notes || null,
      equipement_info: cleanedEquipement(v.equipement),
      performances_energetiques: cleanedPerformances(v.performances_energetiques),
      aides_financieres: cleanedAides(v.aides_financieres),
    })
    .eq("id", id);

  if (updateErr) return { ok: false, error: updateErr.message };

  // Remplacement intégral des lignes, en UNE transaction côté base :
  // un échec ne peut plus laisser le devis sans aucune ligne.
  const remplacement = await remplacerLignesDocument(
    supabase,
    "devis",
    id,
    user.id,
    v.lignes.map((l, idx) => ({
      ordre: idx,
      designation: l.designation,
      nature_fiscale: l.nature_fiscale ?? "bic_prestations",
      type: l.type ?? "ligne",
      quantite: l.quantite,
      prix_unitaire_ht: l.prix_unitaire_ht,
      prix_achat_ttc_unitaire: l.prix_achat_ttc_unitaire ?? null,
      fournisseur: l.fournisseur || null,
      total_ht: Math.round(l.quantite * l.prix_unitaire_ht * 100) / 100,
    })),
  );
  if (!remplacement.ok) return { ok: false, error: remplacement.error };

  await completerPrixAchatCatalogue(supabase, v.lignes).catch(() => 0);

  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  revalidatePath(`/devis/${id}`);
  return { ok: true, data: undefined };
}

/**
 * Bascule le statut d'un devis.
 */
export async function setDevisStatutAction(
  id: string,
  statut: "brouillon" | "envoye" | "accepte" | "refuse",
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: existant } = await supabase
    .from("devis")
    .select(
      "statut, date_validite, facture_id, signature_client_url, retour_signe_url, est_modele",
    )
    .eq("id", id)
    .maybeSingle();
  if (!existant) return { ok: false, error: "Devis introuvable." };

  // Le contrôle porte sur le statut AFFICHÉ (un devis « envoyé » dont
  // la validité est dépassée s'affiche « Expiré » et n'accepte que le
  // retour en brouillon).
  const depuis = statutAffichageDevis(existant.statut, existant.date_validite);
  const autorisee = transitionDevisAutorisee(depuis, statut, {
    signee: devisSigne(existant),
    convertie: !!existant.facture_id,
    modele: existant.est_modele,
  });
  if (!autorisee.ok) return { ok: false, error: autorisee.error };

  // `.eq("statut", …)` + `.select` : la transition n'est appliquée que
  // si le devis est toujours dans l'état lu (deux onglets ouverts).
  const { data: modifie, error } = await supabase
    .from("devis")
    .update({ statut })
    .eq("id", id)
    .eq("statut", existant.statut)
    .select("id");
  if (error) return { ok: false, error: error.message };
  if (!modifie || modifie.length === 0) {
    return {
      ok: false,
      error: "Le devis a changé entre-temps — rechargez la page.",
    };
  }

  // Le devis quitte le brouillon : fige les mentions émetteur.
  if (statut !== "brouillon") {
    await figerEmetteurDocument(supabase, "devis", id);
  }

  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  revalidatePath(`/devis/${id}`);
  return { ok: true, data: undefined };
}

// NB : la duplication de devis ne passe plus par une server action —
// le bouton « Dupliquer » ouvre /devis/nouveau?source=<id> avec le
// formulaire pré-rempli (voir lib/devis-prefill.ts). Aucun numéro
// n'est consommé tant que l'utilisateur ne valide pas.

/**
 * Supprime un devis (uniquement les brouillons).
 */
export async function deleteDevisAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("devis")
    .select("statut, facture_id, signature_client_url, retour_signe_url")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { ok: false, error: "Devis introuvable." };

  // Verrou d'abord : le message « devis signé » est plus parlant que
  // « seuls les brouillons… » si la signature est la vraie raison.
  const verrou = motifVerrouDevis({
    signee: devisSigne(existing),
    convertie: !!existing.facture_id,
  });
  if (verrou) return { ok: false, error: verrou };

  if (existing.statut !== "brouillon") {
    return {
      ok: false,
      error: "Seuls les brouillons peuvent être supprimés.",
    };
  }
  const { error } = await supabase.from("devis").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  return { ok: true, data: undefined };
}

/**
 * Convertit un devis accepté en facture (brouillon).
 * Recopie les lignes, l'équipement, et les aides financières.
 * Lie les deux documents via `devis.facture_id`.
 */
export async function convertirDevisEnFactureAction(
  devisId: string,
): Promise<ActionResult<{ factureId: string; numero: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  // Charger le devis + ses lignes
  const { data: devis } = await supabase
    .from("devis")
    .select("*")
    .eq("id", devisId)
    .maybeSingle();
  if (!devis) return { ok: false, error: "Devis introuvable." };

  // Seul un devis accepté se convertit (la signature client le passe
  // déjà en accepté, le flux signé reste donc direct).
  const autorisee = conversionDevisAutorisee(devis.statut, {
    convertie: !!devis.facture_id,
    modele: devis.est_modele,
  });
  if (!autorisee.ok) return { ok: false, error: autorisee.error };

  const { data: lignes } = await supabase
    .from("devis_lignes")
    .select("*")
    .eq("devis_id", devisId)
    .order("ordre");
  if (!lignes || lignes.length === 0) {
    return { ok: false, error: "Le devis ne contient aucune ligne." };
  }

  // Numéro de facture
  const { data: numero, error: numeroErr } = await supabase.rpc(
    "next_document_number",
    { p_type: "facture" },
  );
  if (numeroErr || !numero) {
    return {
      ok: false,
      error: numeroErr?.message ?? "Échec de la génération du numéro.",
    };
  }

  // Création facture (brouillon)
  const today = aujourdhuiParis();
  // Échéance calculée sur la date d'émission (heure de Paris), pas sur
  // l'horloge UTC : entre 0 h et 2 h, elle tombait à J+29.
  const echeance = ajouterJours(today, 30);

  const { data: facture, error: insertErr } = await supabase
    .from("factures")
    .insert({
      user_id: user.id,
      numero,
      client_id: devis.client_id,
      date_emission: today,
      date_echeance: echeance,
      date_prestation: devis.date_debut_travaux,
      date_prestation_fin:
        devis.date_debut_travaux && devis.duree_estimee_jours
          ? ajouterJours(devis.date_debut_travaux, devis.duree_estimee_jours - 1)
          : null,
      type_activite: devis.type_activite,
      statut: "brouillon",
      total_ht: devis.total_ht,
      conditions_paiement: devis.conditions,
      // Lien vers le devis d'origine (imprimé sur la facture) et lieu
      // des travaux repris tels quels.
      devis_id: devis.id,
      adresse_chantier: devis.adresse_chantier ?? null,
      notes: `Convertie depuis le devis ${devis.numero}.`,
      equipement_info: devis.equipement_info,
      aides_financieres: devis.aides_financieres,
    })
    .select("id, numero")
    .single();

  if (insertErr || !facture) {
    return {
      ok: false,
      error: insertErr?.message ?? "Échec de la création de la facture.",
    };
  }

  // Recopie des lignes
  const lignesPayload = lignes.map((l, idx) => ({
    user_id: user.id,
    facture_id: facture.id,
    ordre: idx,
    designation: l.designation,
    nature_fiscale: l.nature_fiscale ?? "bic_prestations",
    type: l.type ?? "ligne",
    quantite: Number(l.quantite),
    prix_unitaire_ht: Number(l.prix_unitaire_ht),
    prix_achat_ttc_unitaire: l.prix_achat_ttc_unitaire ?? null,
    fournisseur: l.fournisseur ?? null,
    total_ht: Number(l.total_ht),
  }));
  const { error: lignesErr } = await supabase
    .from("factures_lignes")
    .insert(lignesPayload);
  if (lignesErr) {
    await supabase.from("factures").delete().eq("id", facture.id);
    return { ok: false, error: lignesErr.message };
  }

  // Lien devis → facture. `.is("facture_id", null)` + contrôle du
  // résultat : deux conversions simultanées ne peuvent pas créer deux
  // factures pour le même devis — la seconde est annulée proprement.
  const { data: lie, error: lienErr } = await supabase
    .from("devis")
    .update({ facture_id: facture.id, statut: "accepte" })
    .eq("id", devisId)
    .is("facture_id", null)
    .select("id");
  if (lienErr || !lie || lie.length === 0) {
    await supabase.from("factures_lignes").delete().eq("facture_id", facture.id);
    await supabase.from("factures").delete().eq("id", facture.id);
    return {
      ok: false,
      error:
        lienErr?.message ?? "Ce devis vient d'être converti dans un autre onglet.",
    };
  }

  // Devis accepté = engageant : mentions émetteur figées.
  await figerEmetteurDocument(supabase, "devis", devisId);

  revalidatePath("/devis");
  revalidatePath("/devis/modeles");
  revalidatePath(`/devis/${devisId}`);
  revalidatePath("/factures");
  return { ok: true, data: { factureId: facture.id, numero: facture.numero } };
}

// ----- Helpers internes -----

function cleanedEquipement(eq: DevisFormValues["equipement"]): Json {
  const out: Record<string, string | number> = {};
  if (eq.marque) out.marque = eq.marque;
  if (eq.modele) out.modele = eq.modele;
  if (eq.num_serie) out.num_serie = eq.num_serie;
  if (eq.fluide_frigo_type) out.fluide_frigo_type = eq.fluide_frigo_type;
  if (eq.fluide_frigo_kg !== null && eq.fluide_frigo_kg !== undefined) {
    out.fluide_frigo_kg = eq.fluide_frigo_kg;
  }
  return out as Json;
}

function cleanedPerformances(
  p: DevisFormValues["performances_energetiques"],
): Json {
  const out: Record<string, string | number> = {};
  if (p.cop !== null && p.cop !== undefined) out.cop = p.cop;
  if (p.scop !== null && p.scop !== undefined) out.scop = p.scop;
  if (p.seer !== null && p.seer !== undefined) out.seer = p.seer;
  if (p.classe_energetique) out.classe_energetique = p.classe_energetique;
  return out as Json;
}

function cleanedAides(a: DevisFormValues["aides_financieres"]): Json {
  const out: Record<string, number> = {};
  if (a.maprimerenov !== null && a.maprimerenov !== undefined)
    out.maprimerenov = a.maprimerenov;
  if (a.cee !== null && a.cee !== undefined) out.cee = a.cee;
  if (a.eco_ptz !== null && a.eco_ptz !== undefined) out.eco_ptz = a.eco_ptz;
  return out as Json;
}

/**
 * Prolonge la validité d'un devis envoyé (ou expiré) de `jours` à partir
 * d'aujourd'hui, sans repasser par le brouillon : le devis garde son
 * numéro, son contenu et son statut « envoyé » ; le lien de signature
 * en ligne, s'il existe, est prolongé d'autant. Un devis signé ou
 * facturé ne se prolonge pas.
 */
export async function prolongerValiditeDevisAction(id: string, jours = 30): Promise<ActionResult<{ date_validite: string }>> {
  const n = Math.round(Number(jours));
  if (!Number.isFinite(n) || n < 1 || n > 180) return { ok: false, error: "Durée de prolongation : entre 1 et 180 jours." };
  const supabase = await createClient();
  const { data: existant } = await supabase
    .from("devis")
    .select("statut, facture_id, signature_client_url, retour_signe_url, est_modele, access_token")
    .eq("id", id)
    .maybeSingle();
  if (!existant) return { ok: false, error: "Devis introuvable." };
  if (existant.est_modele) return { ok: false, error: MOTIF_DEVIS_MODELE };
  if (existant.facture_id) return { ok: false, error: MOTIF_DEVIS_CONVERTI };
  if (devisSigne(existant)) return { ok: false, error: MOTIF_DEVIS_SIGNE };
  if (existant.statut !== "envoye") return { ok: false, error: "Seul un devis envoyé (ou expiré) se prolonge." };
  const today = aujourdhuiParis();
  const date_validite = ajouterJours(today, n);
  const { error } = await supabase
    .from("devis")
    .update({
      date_validite,
      ...(existant.access_token ? { token_expires_at: expirationLienDevis(date_validite, new Date().toISOString()) } : {}),
    })
    .eq("id", id)
    .eq("statut", "envoye");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/devis");
  revalidatePath(`/devis/${id}`);
  revalidatePath("/dashboard");
  return { ok: true, data: { date_validite } };
}
