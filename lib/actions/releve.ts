"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { createFactureAction } from "@/lib/actions/factures";
import { aujourdhuiParis } from "@/lib/dates";
import { ajouterJoursYmd } from "@/lib/mcp/aide";
import { designationReleve, intitulePeriode, type InterventionReleve } from "@/lib/releve";
import type { FactureFormValues } from "@/lib/validations/facture";

type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

export type LigneReleve = InterventionReleve & { designation: string };

export type DonneesReleve = {
  donneurs: Array<{ id: string; nom: string }>;
  donneur: { id: string; nom: string } | null;
  lignes: LigneReleve[];
  /** Interventions passées à facturer, sans client ni donneur d'ordre : candidates au rattachement. */
  sansClient: number;
};

/**
 * Tout ce qu'il faut pour préparer le relevé d'un donneur d'ordre : ses
 * interventions passées non encore facturées, avec un libellé de ligne
 * prêt, et le nombre d'interventions « orphelines » à lui rattacher.
 */
export async function donneesReleve(donneurId?: string | null): Promise<DonneesReleve> {
  const supabase = await createClient();
  const aujourdhui = aujourdhuiParis();
  const [{ data: donneursData }, { count: sansClient }] = await Promise.all([
    supabase.from("clients").select("id, nom").eq("est_donneur_ordre", true).order("nom"),
    supabase
      .from("interventions")
      .select("id", { count: "exact", head: true })
      .is("facture_id", null)
      .is("supprime_le", null)
      .is("client_id", null)
      .is("donneur_ordre_id", null)
      .eq("a_facturer", true)
      .lte("date_intervention", aujourdhui),
  ]);
  const donneurs = donneursData ?? [];
  const donneur = donneurs.find((d) => d.id === donneurId) ?? donneurs[0] ?? null;
  if (!donneur) return { donneurs, donneur: null, lignes: [], sansClient: sansClient ?? 0 };

  const { data } = await supabase
    .from("interventions")
    .select("id, date_intervention, heure_debut, type, description, client:clients!client_id(nom)")
    .eq("donneur_ordre_id", donneur.id)
    .is("facture_id", null)
    .is("supprime_le", null)
    .eq("a_facturer", true)
    .lte("date_intervention", aujourdhui)
    .order("date_intervention", { ascending: true })
    .limit(500);
  type Row = { id: string; date_intervention: string; heure_debut: string | null; type: string; description: string | null; client: { nom: string } | null };
  const lignes = ((data ?? []) as unknown as Row[]).map((r) => {
    const it: InterventionReleve = { id: r.id, date_intervention: r.date_intervention, heure_debut: r.heure_debut, type: r.type, description: r.description, client_nom: r.client?.nom ?? null };
    return { ...it, designation: designationReleve(it) };
  });
  return { donneurs, donneur, lignes, sansClient: sansClient ?? 0 };
}

/** Rattache au donneur d'ordre toutes les interventions passées à facturer qui n'ont ni client ni donneur d'ordre. */
export async function rattacherSansClientAuDonneurAction(donneurId: string): Promise<ActionResult<{ nb: number }>> {
  if (!z.string().uuid().safeParse(donneurId).success) return { ok: false, error: "Donneur d'ordre invalide." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interventions")
    .update({ donneur_ordre_id: donneurId })
    .is("facture_id", null)
    .is("supprime_le", null)
    .is("client_id", null)
    .is("donneur_ordre_id", null)
    .eq("a_facturer", true)
    .lte("date_intervention", aujourdhuiParis())
    .select("id");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/agenda");
  revalidatePath("/factures/releve");
  return { ok: true, data: { nb: data?.length ?? 0 } };
}

/** L'intervention n'est pas pour ce donneur d'ordre : elle redevient une intervention à facturer normalement. */
/**
 * Plusieurs interventions choisies dans « À facturer » : elles sont
 * pour ce donneur d'ordre (elles passent sur son relevé mensuel).
 */
export async function rattacherInterventionsAuDonneurAction(ids: string[], donneurId: string): Promise<ActionResult<{ nb: number }>> {
  if (!z.string().uuid().safeParse(donneurId).success) return { ok: false, error: "Donneur d'ordre invalide." };
  const propres = ids.filter((id) => z.string().uuid().safeParse(id).success).slice(0, 200);
  if (propres.length === 0) return { ok: false, error: "Aucune intervention choisie." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interventions")
    .update({ donneur_ordre_id: donneurId })
    .in("id", propres)
    .is("facture_id", null)
    .is("supprime_le", null)
    .select("id");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/agenda");
  revalidatePath("/interventions");
  revalidatePath("/factures/releve");
  return { ok: true, data: { nb: data?.length ?? 0 } };
}

export async function retirerDuReleveAction(interventionId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("interventions").update({ donneur_ordre_id: null }).eq("id", interventionId).is("facture_id", null);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/agenda");
  revalidatePath("/factures/releve");
  revalidatePath(`/interventions/${interventionId}`);
  return { ok: true, data: undefined };
}

const releveSchema = z.object({
  donneurId: z.string().uuid(),
  lignes: z
    .array(
      z.object({
        interventionId: z.string().uuid(),
        designation: z.string().trim().min(1).max(500),
        prix_unitaire_ht: z.number().min(0).max(100000),
      }),
    )
    .min(1, "Aucune intervention retenue.")
    .max(300),
  echeanceJours: z.number().int().min(0).max(120).default(30),
});

export type ReleveInput = z.input<typeof releveSchema>;

/**
 * La facture du relevé : une facture au donneur d'ordre (brouillon),
 * une ligne par intervention, puis chaque intervention est marquée
 * facturée par cette facture. Même numérotation et même parcours qu'une
 * facture saisie à la main : à relire et envoyer depuis sa fiche.
 */
export async function creerReleveAction(input: ReleveInput): Promise<ActionResult<{ factureId: string; numero: string; nb: number }>> {
  const parsed = releveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const v = parsed.data;
  const supabase = await createClient();

  const ids = v.lignes.map((l) => l.interventionId);
  const { data: interventions, error } = await supabase
    .from("interventions")
    .select("id, date_intervention, facture_id, donneur_ordre_id")
    .in("id", ids);
  if (error) return { ok: false, error: error.message };
  const parId = new Map((interventions ?? []).map((i) => [i.id, i]));
  for (const id of ids) {
    const it = parId.get(id);
    if (!it) return { ok: false, error: "Une intervention du relevé est introuvable." };
    if (it.facture_id) return { ok: false, error: "Une intervention du relevé est déjà facturée : rechargez la page." };
    if (it.donneur_ordre_id !== v.donneurId) return { ok: false, error: "Une intervention du relevé n'est pas rattachée à ce donneur d'ordre." };
  }

  const dates = ids.map((id) => parId.get(id)!.date_intervention);
  const debut = [...dates].sort()[0]!;
  const fin = [...dates].sort().reverse()[0]!;
  const aujourdhui = aujourdhuiParis();
  const valeurs = {
    client_id: v.donneurId,
    type_activite: "entretien",
    date_emission: aujourdhui,
    date_echeance: ajouterJoursYmd(aujourdhui, v.echeanceJours),
    date_prestation: debut,
    date_prestation_fin: fin !== debut ? fin : "",
    conditions_paiement: "",
    adresse_chantier: "",
    notes: intitulePeriode(dates),
    exclure_relances_auto: false,
    lignes: v.lignes.map((l) => ({ designation: l.designation, quantite: 1, prix_unitaire_ht: l.prix_unitaire_ht, prix_achat_ttc_unitaire: null, fournisseur: "", nature_fiscale: "bic_prestations", type: "ligne" })),
  } as unknown as FactureFormValues;
  const res = await createFactureAction(valeurs);
  if (!res.ok) return res;

  const { error: erreurLien } = await supabase.from("interventions").update({ facture_id: res.data.id }).in("id", ids).is("facture_id", null);
  if (erreurLien) return { ok: false, error: `Facture ${res.data.numero} créée, mais les interventions n'ont pas pu y être rattachées : ${erreurLien.message}` };

  revalidatePath("/agenda");
  revalidatePath("/factures");
  revalidatePath("/factures/releve");
  revalidatePath("/dashboard");
  return { ok: true, data: { factureId: res.data.id, numero: res.data.numero, nb: ids.length } };
}
