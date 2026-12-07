import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { aujourdhuiParis } from "@/lib/dates";
import { ajouterJours } from "@/lib/agenda-vues";
import { conversionDevisAutorisee } from "@/lib/devis-transitions";
import { figerEmetteurDocument } from "@/lib/actions/emetteur-helpers";
import { remplacerLignesDocument } from "@/lib/actions/lignes-helpers";
import { formatEuros } from "@/lib/format";
import type { Database } from "@/types/database";

/**
 * Conversion devis → facture et facture d'acompte, PARTAGÉES entre les
 * actions (session de l'artisan) et la signature en ligne (clé service,
 * au nom du propriétaire du devis). Le client reçu fait foi pour les
 * droits ; `userId` filtre toujours explicitement, car la clé service ne
 * passe pas par la RLS.
 */
type Db = SupabaseClient<Database>;
type Resultat<T> = { ok: true; data: T } | { ok: false; error: string };

function natureMajoritaire(lignes: Array<{ total_ht: number | string; nature_fiscale?: string | null }>): string {
  const totaux = new Map<string, number>();
  for (const l of lignes) {
    const n = l.nature_fiscale ?? "bic_prestations";
    totaux.set(n, (totaux.get(n) ?? 0) + Number(l.total_ht));
  }
  let meilleure = "bic_prestations";
  let max = -1;
  totaux.forEach((t, n) => {
    if (t > max) {
      max = t;
      meilleure = n;
    }
  });
  return meilleure;
}

/**
 * Crée la facture (brouillon) reprenant un devis accepté : lignes,
 * équipement, aides ; lie devis.facture_id (une seule fois, même en
 * double appel) et fige les mentions émetteur du devis.
 */
export async function convertirDevisEnFacture(db: Db, userId: string, devisId: string): Promise<Resultat<{ factureId: string; numero: string }>> {
  const { data: devis } = await db.from("devis").select("*").eq("id", devisId).eq("user_id", userId).maybeSingle();
  if (!devis) return { ok: false, error: "Devis introuvable." };

  const autorisee = conversionDevisAutorisee(devis.statut, { convertie: !!devis.facture_id, modele: devis.est_modele });
  if (!autorisee.ok) return { ok: false, error: autorisee.error };

  const { data: lignes } = await db.from("devis_lignes").select("*").eq("devis_id", devisId).order("ordre");
  if (!lignes || lignes.length === 0) return { ok: false, error: "Le devis ne contient aucune ligne." };

  const { data: numero, error: numeroErr } = await db.rpc("next_document_number", { p_type: "facture" });
  if (numeroErr || !numero) return { ok: false, error: numeroErr?.message ?? "Échec de la génération du numéro." };

  const today = aujourdhuiParis();
  const echeance = ajouterJours(today, 30);
  const { data: facture, error: insertErr } = await db
    .from("factures")
    .insert({
      user_id: userId,
      numero,
      client_id: devis.client_id,
      date_emission: today,
      date_echeance: echeance,
      date_prestation: devis.date_debut_travaux,
      date_prestation_fin:
        devis.date_debut_travaux && devis.duree_estimee_jours ? ajouterJours(devis.date_debut_travaux, devis.duree_estimee_jours - 1) : null,
      type_activite: devis.type_activite,
      statut: "brouillon",
      total_ht: devis.total_ht,
      conditions_paiement: devis.conditions,
      devis_id: devis.id,
      adresse_chantier: devis.adresse_chantier ?? null,
      notes: `Convertie depuis le devis ${devis.numero}.`,
      equipement_info: devis.equipement_info,
      aides_financieres: devis.aides_financieres,
    })
    .select("id, numero")
    .single();
  if (insertErr || !facture) return { ok: false, error: insertErr?.message ?? "Échec de la création de la facture." };

  const lignesPayload = lignes.map((l, idx) => ({
    user_id: userId,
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
  const { error: lignesErr } = await db.from("factures_lignes").insert(lignesPayload);
  if (lignesErr) {
    await db.from("factures").delete().eq("id", facture.id);
    return { ok: false, error: lignesErr.message };
  }

  const { data: lie, error: lienErr } = await db
    .from("devis")
    .update({ facture_id: facture.id, statut: "accepte" })
    .eq("id", devisId)
    .is("facture_id", null)
    .select("id");
  if (lienErr || !lie || lie.length === 0) {
    await db.from("factures_lignes").delete().eq("facture_id", facture.id);
    await db.from("factures").delete().eq("id", facture.id);
    return { ok: false, error: lienErr?.message ?? "Ce devis vient d'être converti dans un autre onglet." };
  }

  await figerEmetteurDocument(db as never, "devis", devisId);
  return { ok: true, data: { factureId: facture.id, numero: facture.numero } };
}

/**
 * Facture d'acompte (brouillon) liée à une facture normale : montant
 * par pourcentage (prioritaire) ou fixe, cumul des acomptes borné au
 * total, impossible une fois le solde facturé.
 */
export async function creerFactureAcompte(
  db: Db,
  userId: string,
  parentId: string,
  options: { pourcentage?: number | null; montant?: number | null },
): Promise<Resultat<{ factureId: string; numero: string; montant: number }>> {
  const { data: parent } = await db.from("factures").select("*").eq("id", parentId).eq("user_id", userId).maybeSingle();
  if (!parent) return { ok: false, error: "Facture parent introuvable." };
  if (parent.type_facture !== "normale") return { ok: false, error: "Un acompte ne peut être créé que depuis une facture normale." };
  if (parent.statut === "annulee") return { ok: false, error: "La facture d'origine est annulée." };

  let montant: number;
  let pct: number | null = null;
  if (options.pourcentage !== undefined && options.pourcentage !== null) {
    if (!Number.isFinite(options.pourcentage) || options.pourcentage <= 0 || options.pourcentage > 100) {
      return { ok: false, error: "Pourcentage invalide : entre 0 et 100." };
    }
    pct = options.pourcentage;
    montant = Math.round(Number(parent.total_ht) * (options.pourcentage / 100) * 100) / 100;
  } else if (options.montant !== undefined && options.montant !== null) {
    if (!Number.isFinite(options.montant) || options.montant <= 0 || options.montant >= Number(parent.total_ht)) {
      return { ok: false, error: "Montant invalide (doit être < total parent)." };
    }
    montant = Math.round(options.montant * 100) / 100;
  } else {
    return { ok: false, error: "Pourcentage ou montant requis." };
  }

  const [{ data: enfants }, { data: lignesParent }] = await Promise.all([
    db.from("factures").select("total_ht, type_facture").eq("facture_parent_id", parentId).neq("statut", "annulee"),
    db.from("factures_lignes").select("total_ht, nature_fiscale").eq("facture_id", parentId),
  ]);
  if ((enfants ?? []).some((e) => e.type_facture === "solde")) return { ok: false, error: "Le solde est déjà facturé : plus d'acompte possible." };
  const totalAcomptes = (enfants ?? []).filter((e) => e.type_facture === "acompte").reduce((s, e) => s + Number(e.total_ht), 0);
  if (totalAcomptes + montant > Number(parent.total_ht) + 0.005) {
    return { ok: false, error: `Les acomptes dépasseraient le total : ${formatEuros(totalAcomptes)} déjà facturés sur ${formatEuros(Number(parent.total_ht))}.` };
  }

  const { data: numero, error: numeroErr } = await db.rpc("next_document_number", { p_type: "facture" });
  if (numeroErr || !numero) return { ok: false, error: numeroErr?.message ?? "Échec numérotation." };

  const today = aujourdhuiParis();
  const { data: facture, error: insertErr } = await db
    .from("factures")
    .insert({
      user_id: userId,
      numero,
      client_id: parent.client_id,
      date_emission: today,
      date_echeance: ajouterJours(today, 30),
      type_activite: parent.type_activite,
      statut: "brouillon",
      total_ht: montant,
      type_facture: "acompte",
      facture_parent_id: parent.id,
      pourcentage_acompte: pct,
      conditions_paiement: parent.conditions_paiement,
      equipement_info: parent.equipement_info,
      aides_financieres: parent.aides_financieres,
    })
    .select("id, numero")
    .single();
  if (insertErr || !facture) return { ok: false, error: insertErr?.message ?? "Échec création." };

  const designation = pct ? `Acompte de ${pct}% sur facture ${parent.numero}` : `Acompte sur facture ${parent.numero}`;
  const remplacement = await remplacerLignesDocument(db as never, "facture", facture.id, userId, [
    { ordre: 0, designation, nature_fiscale: natureMajoritaire(lignesParent ?? []), type: "ligne", quantite: 1, prix_unitaire_ht: montant, prix_achat_ttc_unitaire: null, fournisseur: null, total_ht: montant },
  ]);
  if (!remplacement.ok) {
    await db.from("factures").delete().eq("id", facture.id);
    return { ok: false, error: remplacement.error };
  }
  return { ok: true, data: { factureId: facture.id, numero: facture.numero, montant } };
}

/**
 * À la signature d'un devis avec acompte : facture de référence
 * (conversion) + facture d'acompte, toutes deux en brouillon, prêtes à
 * être relues et envoyées. Null si le devis n'a pas d'acompte.
 */
export async function preparerAcompteApresSignature(
  db: Db,
  userId: string,
  devis: { id: string; total_ht: number | string; acompte_pct: number | string | null; acompte_montant: number | string | null },
): Promise<Resultat<{ factureId: string; factureNumero: string; acompteId: string; acompteNumero: string; montant: number }> | null> {
  const pct = devis.acompte_pct !== null ? Number(devis.acompte_pct) : null;
  const montant = devis.acompte_montant !== null ? Number(devis.acompte_montant) : null;
  if (!(pct && pct > 0) && !(montant && montant > 0)) return null;
  const conversion = await convertirDevisEnFacture(db, userId, devis.id);
  if (!conversion.ok) return conversion;
  const acompte = await creerFactureAcompte(db, userId, conversion.data.factureId, pct && pct > 0 ? { pourcentage: pct } : { montant });
  if (!acompte.ok) return acompte;
  return { ok: true, data: { factureId: conversion.data.factureId, factureNumero: conversion.data.numero, acompteId: acompte.data.factureId, acompteNumero: acompte.data.numero, montant: acompte.data.montant } };
}
