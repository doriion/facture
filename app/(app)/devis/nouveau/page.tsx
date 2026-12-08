import Link from "next/link";
import { ArrowLeft, Copy } from "lucide-react";

import { listClients } from "@/lib/actions/clients";
import { listProduits } from "@/lib/actions/produits";
import { getProfil } from "@/lib/actions/profil";
import { getDevis } from "@/lib/actions/devis";
import { getIntervention } from "@/lib/actions/interventions";
import { extraireAdresse } from "@/lib/agenda-contact";
import { getBaremeEntretien } from "@/lib/actions/bareme-entretien";
import { buildDevisDuplicata, type DevisPrefill } from "@/lib/devis-prefill";
import { nomModeleAffiche } from "@/lib/modeles-devis";
import { assujettiTvaEffectif } from "@/lib/tva-garde";
import { Button } from "@/components/ui/button";
import { DevisForm } from "@/components/devis/devis-form";

export const metadata = { title: "Nouveau devis — NG Gestion" };

export default async function NouveauDevisPage(
  props: {
    searchParams: Promise<{ source?: string; visite?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const [clients, produits, profil, baremeEntretien] = await Promise.all([
    listClients(),
    listProduits({ inclureInactifs: false }),
    getProfil(),
    getBaremeEntretien(),
  ]);

  // Duplication / création depuis un modèle : ?source=<devisId> ouvre
  // le formulaire pré-rempli depuis le devis source (sans le client,
  // dates remises à aujourd'hui). Rien n'est créé — et aucun numéro
  // consommé — tant que l'utilisateur ne valide pas.
  let prefill: DevisPrefill | undefined;
  let sourceNumero: string | undefined;
  let sourceModele: string | undefined;
  let visiteTexte: string | undefined;

  // Depuis une visite pour devis : le client (s'il est fiché) et
  // l'adresse lue dans le rendez-vous sont déjà en place.
  if (searchParams.visite) {
    const { intervention, client } = await getIntervention(searchParams.visite);
    if (intervention) {
      const adresse = client?.adresse_ligne1 ? "" : (extraireAdresse(intervention.description) ?? "");
      prefill = { devis: { client_id: client?.id ?? "", adresse_chantier: adresse || null }, lignes: [] };
      visiteTexte = (intervention.description ?? "").trim().split("\n")[0] || "visite";
    }
  }

  if (searchParams.source) {
    const { devis: source, lignes } = await getDevis(searchParams.source);
    if (source) {
      prefill = buildDevisDuplicata(source, lignes, {
        dureeValiditeJours: profil?.duree_validite_devis_jours,
      });
      sourceNumero = source.numero;
      if (source.est_modele) sourceModele = nomModeleAffiche(source);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 max-md:hidden">
          <Link href="/devis">
            <ArrowLeft className="size-4" />
            Retour aux devis
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Nouveau devis</h1>
        <p className="text-sm text-muted-foreground">
          Le devis sera créé en brouillon. Vous pourrez ensuite le marquer
          envoyé, télécharger le PDF, et le convertir en facture une fois
          accepté.
        </p>
      </div>

      {visiteTexte && (
        <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <Copy className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            Devis qui fait suite à la visite <strong>« {visiteTexte} »</strong>
            {prefill?.devis.client_id ? " : client déjà choisi." : " : le client n'est pas encore fiché, choisissez-le ou créez-le."}
          </p>
        </div>
      )}

      {sourceNumero && (
        <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <Copy className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            {sourceModele ? (
              <>
                Formulaire pré-rempli depuis le modèle{" "}
                <strong>« {sourceModele} »</strong>
              </>
            ) : (
              <>
                Formulaire pré-rempli depuis le devis{" "}
                <strong>{sourceNumero}</strong>
              </>
            )}{" "}
            (lignes, équipement, performances, conditions). Choisissez le
            client, ajustez si besoin, puis créez le devis : il reçoit son
            numéro à l&apos;enregistrement.
          </p>
        </div>
      )}

      {clients.length === 0 ? (
        <div className="rounded-lg border border-dashed py-16 text-center text-sm text-muted-foreground">
          <p className="mb-3">
            Vous n'avez pas encore de client. Créez-en un avant de pouvoir
            établir un devis.
          </p>
          <Button asChild>
            <Link href="/clients">Aller aux clients</Link>
          </Button>
        </div>
      ) : (
        <DevisForm
          clients={clients}
          produits={produits}
          defaultConditions={profil?.conditions_paiement_default}
          dureeValiditeJours={profil?.duree_validite_devis_jours}
          prefill={prefill}
          assujettiTva={assujettiTvaEffectif(profil, null)}
          baremeEntretien={baremeEntretien}
        />
      )}
    </div>
  );
}
