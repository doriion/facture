import "server-only";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { getAgendaEvents } from "@/lib/actions/agenda";
import { createClientAction, getClient, listClients } from "@/lib/actions/clients";
import {
  convertirDevisEnFactureAction,
  createDevisAction,
  getDevis,
  listDevis,
  setDevisStatutAction,
} from "@/lib/actions/devis";
import { envoyerDevisParEmailAction, envoyerFactureParEmailAction, envoyerRelanceDevisAction } from "@/lib/actions/emails";
import { createFactureAction, getFacture, listFactures } from "@/lib/actions/factures";
import { getFilDuJour } from "@/lib/actions/fil-du-jour";
import { createInterventionAction, listInterventions } from "@/lib/actions/interventions";
import { addPaiementAction, getFacturePaiements } from "@/lib/actions/paiements";
import { listProduits } from "@/lib/actions/produits";
import { getFacturesEnRetard } from "@/lib/actions/relances";
import { creerReleveAction, donneesReleve } from "@/lib/actions/releve";
import { regrouperParMois } from "@/lib/releve";
import { createTacheAction, getTaches, getTachesDuJour, setTacheFaitAction } from "@/lib/actions/taches";
import { aujourdhuiParis } from "@/lib/dates";
import { ajouterJoursYmd, numeroCorrespond, plageDates, resoudreUnique, texteJson } from "@/lib/mcp/aide";
import { MODES_PAIEMENT } from "@/lib/paiements-constants";
import { TYPES_ACTIVITE, type FactureFormValues } from "@/lib/validations/facture";
import type { DevisFormValues } from "@/lib/validations/devis";
import { TYPES_INTERVENTION, type InterventionFormValues } from "@/lib/validations/intervention";
import type { ClientFormValues } from "@/lib/validations/client";

type Resultat = { content: Array<{ type: "text"; text: string }>; isError?: boolean };
const texte = (t: string): Resultat => ({ content: [{ type: "text", text: t }] });
const erreur = (t: string): Resultat => ({ content: [{ type: "text", text: `Erreur : ${t}` }], isError: true });

async function proteger(fn: () => Promise<Resultat>): Promise<Resultat> {
  try {
    return await fn();
  } catch (e) {
    return erreur(e instanceof Error ? e.message : String(e));
  }
}

const INSTRUCTIONS = `Tu pilotes NG Gestion, l'application de gestion d'un artisan plombier-chauffagiste-climaticien (Nathan Geneve EI, Grenoble), auto-entrepreneur en franchise de TVA : tous les montants sont hors taxe et aucune TVA ne s'ajoute jamais.
Documents : devis (D-AAAA-NNNN) et factures (F-AAAA-NNNN). Un numéro est accepté entier ou abrégé (« 40 » = D-2026-0040 pour un devis).
Les clients se désignent par leur nom (recherche partielle) ou leur identifiant.
Avant d'envoyer un e-mail, de créer ou de convertir un document, reformule ce qui va être fait et attends la confirmation de l'artisan, sauf s'il l'a déjà donnée clairement.
Les prix d'achat et marges sont privés : ne les mets jamais dans un message destiné à un client.`;

const ligneSchema = z.object({
  designation: z.string().min(1).max(500),
  quantite: z.number().positive().default(1),
  prix_unitaire_ht: z.number().min(0),
  type: z.enum(["ligne", "titre"]).default("ligne").describe("« titre » = titre de section sans prix"),
});

type ClientRow = Awaited<ReturnType<typeof listClients>>[number];
type DevisRow = Awaited<ReturnType<typeof listDevis>>[number];
type FactureRow = Awaited<ReturnType<typeof listFactures>>[number];

async function trouverClient(reference: string) {
  const ref = reference.trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) {
    const { client } = await getClient(ref);
    return client ? { ok: true as const, valeur: client as ClientRow } : { ok: false as const, erreur: "Client introuvable." };
  }
  const candidats = await listClients({ search: ref });
  return resoudreUnique(ref, candidats, (c) => c.nom, "client");
}

async function trouverDevis(numero: string) {
  const tous = await listDevis();
  const candidats = tous.filter((d: DevisRow) => numeroCorrespond(numero, d.numero));
  return resoudreUnique(numero, candidats, (d) => d.numero, "devis");
}

async function trouverFacture(numero: string) {
  const tous = await listFactures();
  const candidats = tous.filter((f: FactureRow) => numeroCorrespond(numero, f.numero));
  return resoudreUnique(numero, candidats, (f) => f.numero, "facture");
}

const resumeClient = (c: ClientRow) => ({
  id: c.id,
  nom: c.nom,
  type: c.type,
  telephone: c.telephone,
  email: c.email,
  adresse: [c.adresse_ligne1, c.adresse_ligne2, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  notes: c.notes,
});

const resumeDevis = (d: DevisRow) => ({
  id: d.id,
  numero: d.numero,
  client: (d as DevisRow & { client?: { nom?: string } | null }).client?.nom ?? null,
  statut: d.statut,
  total_ht: Number(d.total_ht),
  date_emission: d.date_emission,
  date_validite: d.date_validite,
  email_envoye_le: d.email_envoye_le,
  signe: !!d.signature_client_url || !!d.retour_signe_url,
  facture_id: d.facture_id,
});

const resumeFacture = (f: FactureRow) => ({
  id: f.id,
  numero: f.numero,
  client: (f as FactureRow & { client?: { nom?: string } | null }).client?.nom ?? null,
  statut: f.statut,
  type_facture: f.type_facture,
  total_ht: Number(f.total_ht),
  date_emission: f.date_emission,
  date_echeance: f.date_echeance,
  email_envoye_le: f.email_envoye_le,
});

/** Serveur MCP : un outil par geste du quotidien, au nom du propriétaire. */
export function creerServeurMcp(): McpServer {
  const server = new McpServer({ name: "ng-gestion", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "resume_du_jour",
    {
      title: "Résumé du jour",
      description: "Ce qu'il y a à faire aujourd'hui : rendez-vous, tâches, interventions à facturer, devis à relancer ou à facturer, factures en retard.",
      inputSchema: {},
    },
    async () =>
      proteger(async () => {
        const [fil, taches, retards] = await Promise.all([getFilDuJour(), getTachesDuJour(), getFacturesEnRetard()]);
        return texte(
          texteJson({
            date: fil.date,
            rendez_vous: fil.rdv.map((r) => ({ heure: r.heure_debut?.slice(0, 5), fin: r.heure_fin?.slice(0, 5), titre: r.title, client: r.client_nom, adresse: r.client_adresse, telephone: r.client_telephone, type: r.kind })),
            taches: taches.map((t) => ({ id: t.id, titre: t.titre, echeance: t.date_echeance, heure: t.heure, priorite: t.priorite, jours_retard: t.joursRetard })),
            interventions_a_facturer: fil.aFacturer.map((i) => ({ id: i.id, date: i.date_intervention, client: i.client_nom, description: i.description })),
            nb_interventions_a_facturer: fil.nbAFacturer,
            devis_a_facturer: fil.devisAFacturer.map((d) => ({ numero: d.numero, client: d.client_nom, total_ht: d.total_ht })),
            devis_a_relancer: fil.devisARelancer.map((d) => ({ numero: d.numero, client: d.client_nom, total_ht: d.total_ht, jours_sans_reponse: d.joursSansReponse })),
            acomptes_a_envoyer: fil.acomptesAEnvoyer.map((a) => ({ numero: a.numero, client: a.client_nom, total_ht: a.total_ht, sur_facture: a.parent_numero })),
            releves_a_preparer: fil.releves.map((r) => ({ donneur_ordre: r.donneur_nom, nb_interventions: r.nb, depuis: r.depuis })),
            factures_en_retard: retards.factures.map((f) => ({ numero: f.numero, client: f.client_nom, total_ht: f.total_ht, jours_retard: f.joursRetard, echeance: f.date_echeance })),
          }),
        );
      }),
  );

  server.registerTool(
    "rechercher_clients",
    {
      title: "Rechercher des clients",
      description: "Clients par nom, ville ou e-mail (recherche partielle). Sans recherche : tous les clients.",
      inputSchema: { recherche: z.string().optional(), limite: z.number().int().min(1).max(100).default(25) },
    },
    async ({ recherche, limite }) =>
      proteger(async () => {
        const clients = await listClients({ search: recherche });
        return texte(texteJson({ total: clients.length, clients: clients.slice(0, limite).map(resumeClient) }));
      }),
  );

  server.registerTool(
    "fiche_client",
    {
      title: "Fiche d'un client",
      description: "Coordonnées complètes d'un client et ses derniers devis et factures.",
      inputSchema: { client: z.string().describe("Nom (partiel) ou identifiant") },
    },
    async ({ client }) =>
      proteger(async () => {
        const r = await trouverClient(client);
        if (!r.ok) return erreur(r.erreur);
        const fiche = await getClient(r.valeur.id);
        if (!fiche.client) return erreur("Client introuvable.");
        return texte(
          texteJson({
            client: resumeClient(fiche.client as ClientRow),
            devis: fiche.devis.slice(0, 10).map((d) => ({ numero: d.numero, statut: d.statut, total_ht: Number(d.total_ht), date: d.date_emission })),
            factures: fiche.factures.slice(0, 10).map((f) => ({ numero: f.numero, statut: f.statut, total_ht: Number(f.total_ht), date: f.date_emission })),
          }),
        );
      }),
  );

  server.registerTool(
    "creer_client",
    {
      title: "Créer un client",
      description: "Nouvelle fiche client. Type « professionnel » exige un SIRET.",
      inputSchema: {
        nom: z.string().min(1).max(150),
        type: z.enum(["particulier", "professionnel", "syndic"]).default("particulier"),
        telephone: z.string().optional(),
        email: z.string().optional(),
        adresse_ligne1: z.string().optional(),
        code_postal: z.string().optional(),
        ville: z.string().optional(),
        siret: z.string().optional(),
        notes: z.string().optional(),
      },
    },
    async (args) =>
      proteger(async () => {
        const valeurs = {
          nom: args.nom,
          type: args.type,
          siret: args.siret ?? "",
          raison_sociale: "",
          adresse_ligne1: args.adresse_ligne1 ?? "",
          adresse_ligne2: "",
          code_postal: args.code_postal ?? "",
          ville: args.ville ?? "",
          pays: "France",
          email: args.email ?? "",
          telephone: args.telephone ?? "",
          notes: args.notes ?? "",
        } as unknown as ClientFormValues;
        const res = await createClientAction(valeurs);
        return res.ok ? texte(`Client créé (id ${res.data.id}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "lister_devis",
    {
      title: "Lister les devis",
      description: "Devis récents, filtrables par statut (brouillon, envoye, accepte, refuse, expire, sans_reponse) et par client.",
      inputSchema: { statut: z.string().optional(), client: z.string().optional(), limite: z.number().int().min(1).max(100).default(20) },
    },
    async ({ statut, client, limite }) =>
      proteger(async () => {
        let clientId: string | undefined;
        if (client) {
          const r = await trouverClient(client);
          if (!r.ok) return erreur(r.erreur);
          clientId = r.valeur.id;
        }
        const devis = await listDevis({ statut, client_id: clientId });
        return texte(texteJson({ total: devis.length, devis: devis.slice(0, limite).map(resumeDevis) }));
      }),
  );

  server.registerTool(
    "voir_devis",
    {
      title: "Voir un devis",
      description: "Détail d'un devis : en-tête, client et lignes.",
      inputSchema: { numero: z.string() },
    },
    async ({ numero }) =>
      proteger(async () => {
        const r = await trouverDevis(numero);
        if (!r.ok) return erreur(r.erreur);
        const { devis, lignes, client } = await getDevis(r.valeur.id);
        if (!devis) return erreur("Devis introuvable.");
        return texte(
          texteJson({
            devis: { ...resumeDevis(devis as unknown as DevisRow), type_activite: devis.type_activite, notes: devis.notes, conditions: devis.conditions, adresse_chantier: devis.adresse_chantier, acompte_pct: devis.acompte_pct, date_signature: devis.date_signature },
            client: client ? { nom: client.nom, email: client.email, telephone: client.telephone } : null,
            lignes: lignes.map((l) => ({ designation: l.designation, quantite: Number(l.quantite), prix_unitaire_ht: Number(l.prix_unitaire_ht), total_ht: Number(l.total_ht), type: l.type })),
          }),
        );
      }),
  );

  server.registerTool(
    "creer_devis",
    {
      title: "Créer un devis",
      description: "Nouveau devis en brouillon pour un client, avec ses lignes (prix HT, sans TVA). Numéro attribué par l'application.",
      inputSchema: {
        client: z.string().describe("Nom (partiel) ou identifiant du client"),
        type_activite: z.enum(TYPES_ACTIVITE),
        lignes: z.array(ligneSchema).min(1),
        validite_jours: z.number().int().min(1).max(365).default(30),
        notes: z.string().optional(),
        adresse_chantier: z.string().optional(),
        acompte_pct: z.number().positive().max(100).optional(),
        mode_conclusion: z.enum(["etablissement", "hors_etablissement", "distance"]).default("hors_etablissement").describe("hors_etablissement = signé chez le client (mention de rétractation)"),
      },
    },
    async (args) =>
      proteger(async () => {
        const r = await trouverClient(args.client);
        if (!r.ok) return erreur(r.erreur);
        const aujourdhui = aujourdhuiParis();
        const valeurs = {
          client_id: r.valeur.id,
          type_activite: args.type_activite,
          date_emission: aujourdhui,
          date_validite: ajouterJoursYmd(aujourdhui, args.validite_jours),
          date_debut_travaux: "",
          duree_estimee_jours: null,
          acompte_pct: args.acompte_pct ?? null,
          acompte_montant: null,
          mode_conclusion: args.mode_conclusion,
          signe_a_domicile: args.mode_conclusion === "hors_etablissement",
          adresse_chantier: args.adresse_chantier ?? "",
          conditions: "",
          notes: args.notes ?? "",
          lignes: args.lignes.map((l) => ({ ...l, prix_achat_ttc_unitaire: null, fournisseur: "", nature_fiscale: "bic_prestations" })),
        } as unknown as DevisFormValues;
        const res = await createDevisAction(valeurs);
        return res.ok ? texte(`Devis ${res.data.numero} créé en brouillon (id ${res.data.id}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "envoyer_devis_par_email",
    {
      title: "Envoyer un ou plusieurs devis par e-mail",
      description: "Envoie au client, en UN seul e-mail, le ou les devis indiqués (même client) : un PDF et un lien de signature par devis. Les devis passent en « envoyé ».",
      inputSchema: { numeros: z.array(z.string()).min(1).max(10), message: z.string().max(2000).optional().describe("Mot personnel ajouté dans l'e-mail") },
    },
    async ({ numeros, message }) =>
      proteger(async () => {
        const ids: string[] = [];
        const libelles: string[] = [];
        for (const n of numeros) {
          const r = await trouverDevis(n);
          if (!r.ok) return erreur(r.erreur);
          if (!ids.includes(r.valeur.id)) {
            ids.push(r.valeur.id);
            libelles.push(r.valeur.numero);
          }
        }
        const [principal, ...autres] = ids as [string, ...string[]];
        const res = await envoyerDevisParEmailAction(principal, message, { autresDevisIds: autres });
        return res.ok ? texte(`E-mail envoyé avec ${libelles.length > 1 ? "les devis" : "le devis"} ${libelles.join(", ")}.`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "relancer_devis",
    {
      title: "Relancer un devis",
      description: "E-mail de relance au client pour un devis envoyé sans réponse.",
      inputSchema: { numero: z.string(), message: z.string().max(2000).optional() },
    },
    async ({ numero, message }) =>
      proteger(async () => {
        const r = await trouverDevis(numero);
        if (!r.ok) return erreur(r.erreur);
        const res = await envoyerRelanceDevisAction(r.valeur.id, message);
        return res.ok ? texte(`Relance envoyée pour le devis ${r.valeur.numero}.`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "changer_statut_devis",
    {
      title: "Changer le statut d'un devis",
      description: "Marque un devis accepté (accord reçu par téléphone ou papier), refusé, ou le repasse en brouillon.",
      inputSchema: { numero: z.string(), statut: z.enum(["brouillon", "envoye", "accepte", "refuse", "sans_reponse"]) },
    },
    async ({ numero, statut }) =>
      proteger(async () => {
        const r = await trouverDevis(numero);
        if (!r.ok) return erreur(r.erreur);
        const res = await setDevisStatutAction(r.valeur.id, statut);
        return res.ok ? texte(`Devis ${r.valeur.numero} → ${statut}.`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "convertir_devis_en_facture",
    {
      title: "Convertir un devis en facture",
      description: "Crée la facture (brouillon) reprenant les lignes d'un devis accepté.",
      inputSchema: { numero: z.string() },
    },
    async ({ numero }) =>
      proteger(async () => {
        const r = await trouverDevis(numero);
        if (!r.ok) return erreur(r.erreur);
        const res = await convertirDevisEnFactureAction(r.valeur.id);
        return res.ok ? texte(`Facture ${res.data.numero} créée depuis le devis ${r.valeur.numero} (id ${res.data.factureId}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "releve_en_attente",
    {
      title: "Relevé donneur d'ordre : interventions en attente",
      description: "Interventions faites pour un donneur d'ordre (ex. Air Eco Clim) pas encore facturées, groupées par mois, avec le libellé prévu pour chaque ligne du relevé.",
      inputSchema: { donneur_ordre: z.string().optional().describe("Nom (partiel) du donneur d'ordre ; défaut : le premier") },
    },
    async ({ donneur_ordre }) =>
      proteger(async () => {
        let id: string | null = null;
        if (donneur_ordre) {
          const r = await trouverClient(donneur_ordre);
          if (!r.ok) return erreur(r.erreur);
          id = r.valeur.id;
        }
        const d = await donneesReleve(id);
        if (!d.donneur) return texte("Aucun donneur d'ordre déclaré (fiche client → « Donneur d'ordre »).");
        return texte(
          texteJson({
            donneur_ordre: d.donneur,
            autres_donneurs: d.donneurs.filter((x) => x.id !== d.donneur!.id).map((x) => x.nom),
            interventions_sans_client_non_rattachees: d.sansClient,
            mois: regrouperParMois(d.lignes).map((g) => ({ mois: g.mois, nb: g.items.length, interventions: g.items.map((l) => ({ id: l.id, date: l.date_intervention, libelle: l.designation })) })),
          }),
        );
      }),
  );

  server.registerTool(
    "creer_releve",
    {
      title: "Créer la facture de relevé d'un donneur d'ordre",
      description: "Crée en brouillon la facture mensuelle du donneur d'ordre : une ligne par intervention en attente (toutes, ou celles d'un mois AAAA-MM), au prix HT unitaire indiqué. À relire puis envoyer avec envoyer_facture_par_email.",
      inputSchema: {
        donneur_ordre: z.string().describe("Nom (partiel) du donneur d'ordre"),
        prix_unitaire_ht: z.number().min(0).max(100000),
        mois: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("AAAA-MM ; défaut : toutes les interventions en attente"),
        echeance_jours: z.number().int().min(0).max(120).default(30),
      },
    },
    async ({ donneur_ordre, prix_unitaire_ht, mois, echeance_jours }) =>
      proteger(async () => {
        const r = await trouverClient(donneur_ordre);
        if (!r.ok) return erreur(r.erreur);
        const d = await donneesReleve(r.valeur.id);
        if (!d.donneur || d.donneur.id !== r.valeur.id) return erreur(`${r.valeur.nom} n'est pas déclaré donneur d'ordre.`);
        const lignes = d.lignes.filter((l) => !mois || l.date_intervention.startsWith(mois));
        if (lignes.length === 0) return erreur("Aucune intervention en attente pour ce relevé.");
        const res = await creerReleveAction({ donneurId: d.donneur.id, echeanceJours: echeance_jours, lignes: lignes.map((l) => ({ interventionId: l.id, designation: l.designation, prix_unitaire_ht })) });
        return res.ok ? texte(`Facture ${res.data.numero} créée en brouillon : ${res.data.nb} intervention(s) × ${prix_unitaire_ht} € HT (id ${res.data.factureId}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "lister_factures",
    {
      title: "Lister les factures",
      description: "Factures récentes, filtrables par statut (brouillon, envoyee, payee, retard, annulee) et par client.",
      inputSchema: { statut: z.string().optional(), client: z.string().optional(), limite: z.number().int().min(1).max(100).default(20) },
    },
    async ({ statut, client, limite }) =>
      proteger(async () => {
        let clientId: string | undefined;
        if (client) {
          const r = await trouverClient(client);
          if (!r.ok) return erreur(r.erreur);
          clientId = r.valeur.id;
        }
        const factures = await listFactures({ statut, client_id: clientId });
        return texte(texteJson({ total: factures.length, factures: factures.slice(0, limite).map(resumeFacture) }));
      }),
  );

  server.registerTool(
    "voir_facture",
    {
      title: "Voir une facture",
      description: "Détail d'une facture : en-tête, client, lignes et paiements reçus.",
      inputSchema: { numero: z.string() },
    },
    async ({ numero }) =>
      proteger(async () => {
        const r = await trouverFacture(numero);
        if (!r.ok) return erreur(r.erreur);
        const [{ facture, lignes, client }, paiements] = await Promise.all([getFacture(r.valeur.id), getFacturePaiements(r.valeur.id)]);
        if (!facture) return erreur("Facture introuvable.");
        return texte(
          texteJson({
            facture: { ...resumeFacture(facture as unknown as FactureRow), type_activite: facture.type_activite, notes: facture.notes, date_prestation: facture.date_prestation },
            client: client ? { nom: client.nom, email: client.email, telephone: client.telephone } : null,
            lignes: lignes.map((l) => ({ designation: l.designation, quantite: Number(l.quantite), prix_unitaire_ht: Number(l.prix_unitaire_ht), total_ht: Number(l.total_ht), type: l.type })),
            paiements,
          }),
        );
      }),
  );

  server.registerTool(
    "creer_facture",
    {
      title: "Créer une facture",
      description: "Nouvelle facture en brouillon pour un client, avec ses lignes (HT, sans TVA). Pour facturer un devis accepté, préférer convertir_devis_en_facture.",
      inputSchema: {
        client: z.string(),
        type_activite: z.enum(TYPES_ACTIVITE),
        lignes: z.array(ligneSchema).min(1),
        date_prestation: z.string().optional().describe("AAAA-MM-JJ"),
        echeance_jours: z.number().int().min(0).max(120).default(30),
        notes: z.string().optional(),
        adresse_chantier: z.string().optional(),
      },
    },
    async (args) =>
      proteger(async () => {
        const r = await trouverClient(args.client);
        if (!r.ok) return erreur(r.erreur);
        const aujourdhui = aujourdhuiParis();
        const valeurs = {
          client_id: r.valeur.id,
          type_activite: args.type_activite,
          date_emission: aujourdhui,
          date_echeance: ajouterJoursYmd(aujourdhui, args.echeance_jours),
          date_prestation: args.date_prestation ?? "",
          date_prestation_fin: "",
          conditions_paiement: "",
          adresse_chantier: args.adresse_chantier ?? "",
          notes: args.notes ?? "",
          exclure_relances_auto: false,
          lignes: args.lignes.map((l) => ({ ...l, prix_achat_ttc_unitaire: null, fournisseur: "", nature_fiscale: "bic_prestations" })),
        } as unknown as FactureFormValues;
        const res = await createFactureAction(valeurs);
        return res.ok ? texte(`Facture ${res.data.numero} créée en brouillon (id ${res.data.id}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "envoyer_facture_par_email",
    {
      title: "Envoyer une facture par e-mail",
      description: "Envoie la facture (PDF joint) au client ; elle passe en « envoyée ».",
      inputSchema: { numero: z.string(), message: z.string().max(2000).optional() },
    },
    async ({ numero, message }) =>
      proteger(async () => {
        const r = await trouverFacture(numero);
        if (!r.ok) return erreur(r.erreur);
        const res = await envoyerFactureParEmailAction(r.valeur.id, message);
        return res.ok ? texte(`Facture ${r.valeur.numero} envoyée.`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "enregistrer_paiement",
    {
      title: "Enregistrer un paiement",
      description: "Encaissement reçu sur une facture. Sans montant : le solde restant. La facture passe « payée » quand le solde est atteint.",
      inputSchema: {
        numero: z.string(),
        montant: z.number().positive().optional(),
        mode: z.enum(MODES_PAIEMENT).default("virement"),
        date: z.string().optional().describe("AAAA-MM-JJ, défaut aujourd'hui"),
        reference: z.string().optional(),
      },
    },
    async ({ numero, montant, mode, date, reference }) =>
      proteger(async () => {
        const r = await trouverFacture(numero);
        if (!r.ok) return erreur(r.erreur);
        let somme = montant;
        if (somme === undefined) {
          const p = await getFacturePaiements(r.valeur.id);
          if (!Number.isFinite(p.reste_du) || p.reste_du <= 0) return erreur("Rien ne reste dû sur cette facture : indiquez le montant si besoin.");
          somme = Math.round(p.reste_du * 100) / 100;
        }
        const res = await addPaiementAction(r.valeur.id, { date_paiement: date ?? aujourdhuiParis(), montant: somme, mode, reference });
        return res.ok ? texte(`Paiement de ${somme.toFixed(2)} € enregistré sur ${r.valeur.numero}.`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "agenda",
    {
      title: "Agenda",
      description: "Rendez-vous (interventions, visites d'entretien, débuts de travaux, échéances) entre deux dates. Défaut : les 7 prochains jours.",
      inputSchema: { du: z.string().optional().describe("AAAA-MM-JJ"), au: z.string().optional().describe("AAAA-MM-JJ") },
    },
    async ({ du, au }) =>
      proteger(async () => {
        const plage = plageDates(aujourdhuiParis(), du, au);
        const [annee, mois] = plage.du.split("-").map(Number);
        const data = await getAgendaEvents(annee!, mois!, { depuis: plage.du, jusquau: plage.au });
        const events = data.events
          .filter((e) => e.date_end >= plage.du && e.date_start <= plage.au)
          .sort((a, b) => `${a.date_start} ${a.heure_debut ?? ""}`.localeCompare(`${b.date_start} ${b.heure_debut ?? ""}`))
          .map((e) => ({ id: e.id, date: e.date_start, fin: e.date_end !== e.date_start ? e.date_end : undefined, heure: e.heure_debut?.slice(0, 5), heure_fin: e.heure_fin?.slice(0, 5), type: e.kind, titre: e.title, client: e.client_nom, adresse: e.client_adresse ?? e.lieu, telephone: e.client_telephone, a_facturer: e.a_facturer, facture_emise: e.facture_emise }));
        return texte(texteJson({ ...plage, evenements: events }));
      }),
  );

  server.registerTool(
    "planifier_intervention",
    {
      title: "Planifier une intervention",
      description: "Pose un rendez-vous dans l'agenda (client facultatif).",
      inputSchema: {
        date: z.string().describe("AAAA-MM-JJ"),
        heure_debut: z.string().optional().describe("HH:MM"),
        duree_minutes: z.number().int().min(15).max(600).default(60),
        type: z.enum(TYPES_INTERVENTION).default("depannage"),
        client: z.string().optional(),
        description: z.string().max(2000).optional(),
        a_facturer: z.boolean().default(true),
      },
    },
    async (args) =>
      proteger(async () => {
        let clientId: string | null = null;
        if (args.client) {
          const r = await trouverClient(args.client);
          if (!r.ok) return erreur(r.erreur);
          clientId = r.valeur.id;
        }
        let heureFin = "";
        if (args.heure_debut) {
          const [h, m] = args.heure_debut.split(":").map(Number);
          const total = Math.min((h ?? 0) * 60 + (m ?? 0) + args.duree_minutes, 23 * 60 + 59);
          heureFin = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
        }
        const valeurs = {
          client_id: clientId,
          date_intervention: args.date,
          date_fin: "",
          heure_debut: args.heure_debut ?? "",
          heure_fin: heureFin,
          type: args.type,
          description: args.description ?? "",
          a_facturer: args.a_facturer,
        } as unknown as InterventionFormValues;
        const res = await createInterventionAction(valeurs);
        return res.ok ? texte(`Intervention planifiée le ${args.date}${args.heure_debut ? ` à ${args.heure_debut}` : ""} (id ${res.data.id}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "interventions_client",
    {
      title: "Interventions d'un client",
      description: "Historique des interventions d'un client (dates, type, description, facturée ou non).",
      inputSchema: { client: z.string(), limite: z.number().int().min(1).max(50).default(15) },
    },
    async ({ client, limite }) =>
      proteger(async () => {
        const r = await trouverClient(client);
        if (!r.ok) return erreur(r.erreur);
        const liste = await listInterventions({ client_id: r.valeur.id });
        return texte(
          texteJson(
            liste.slice(0, limite).map((i) => ({ id: i.id, date: i.date_intervention, heure: i.heure_debut?.slice(0, 5), type: i.type, description: i.description, facture: (i as { facture?: { numero?: string } | null }).facture?.numero ?? null, a_facturer: i.a_facturer })),
          ),
        );
      }),
  );

  server.registerTool(
    "lister_taches",
    {
      title: "Lister les tâches",
      description: "Pense-bête : tâches à faire (et faites si demandé).",
      inputSchema: { inclure_faites: z.boolean().default(false) },
    },
    async ({ inclure_faites }) =>
      proteger(async () => {
        const taches = await getTaches();
        return texte(
          texteJson(
            taches
              .filter((t) => inclure_faites || !t.fait)
              .map((t) => ({ id: t.id, titre: t.titre, notes: t.notes, echeance: t.date_echeance, heure: t.heure, priorite: t.priorite, fait: t.fait, lien: t.lien })),
          ),
        );
      }),
  );

  server.registerTool(
    "ajouter_tache",
    {
      title: "Ajouter une tâche",
      description: "Note quelque chose à ne pas oublier, avec échéance facultative.",
      inputSchema: {
        titre: z.string().min(1).max(300),
        date_echeance: z.string().optional().describe("AAAA-MM-JJ"),
        heure: z.string().optional().describe("HH:MM"),
        priorite: z.enum(["normale", "urgente"]).default("normale"),
        notes: z.string().max(2000).optional(),
        client: z.string().optional(),
      },
    },
    async (args) =>
      proteger(async () => {
        let clientId = "";
        if (args.client) {
          const r = await trouverClient(args.client);
          if (!r.ok) return erreur(r.erreur);
          clientId = r.valeur.id;
        }
        const res = await createTacheAction({ titre: args.titre, notes: args.notes ?? "", date_echeance: args.date_echeance ?? "", heure: args.heure ?? "", priorite: args.priorite, client_id: clientId });
        return res.ok ? texte(`Tâche ajoutée (id ${res.data.id}).`) : erreur(res.error);
      }),
  );

  server.registerTool(
    "tache_faite",
    {
      title: "Cocher une tâche",
      description: "Marque une tâche faite (ou la rouvre).",
      inputSchema: { id: z.string().uuid(), fait: z.boolean().default(true) },
    },
    async ({ id, fait }) =>
      proteger(async () => {
        const res = await setTacheFaitAction(id, fait);
        return res.ok ? texte(fait ? "Tâche cochée." : "Tâche rouverte.") : erreur(res.error);
      }),
  );

  server.registerTool(
    "catalogue",
    {
      title: "Catalogue",
      description: "Prestations et fournitures du catalogue (désignation, prix HT, unité), pour composer un devis.",
      inputSchema: { recherche: z.string().optional(), limite: z.number().int().min(1).max(100).default(30) },
    },
    async ({ recherche, limite }) =>
      proteger(async () => {
        const produits = await listProduits({ search: recherche });
        return texte(
          texteJson({
            total: produits.length,
            articles: produits.slice(0, limite).map((p) => ({ id: p.id, designation: p.designation, description: p.description, prix_ht: Number(p.prix_ht), unite: p.unite, categorie: p.categorie })),
          }),
        );
      }),
  );

  return server;
}
