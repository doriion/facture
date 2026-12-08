import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { listDevis } from "@/lib/actions/devis";
import { estAClasser } from "@/lib/devis-classement";
import { Button } from "@/components/ui/button";
import { DevisAClasserListe, type DevisAClasser } from "@/components/devis/devis-a-classer";

export const metadata = { title: "Devis à classer — NG Gestion" };

/**
 * Devis restés sans suite (validité dépassée, ou classés « sans
 * réponse » automatiquement) : dire en un tap ce qu'ils sont devenus.
 */
export default async function DevisAClasserPage() {
  const tous = await listDevis();
  const devis: DevisAClasser[] = tous
    .filter((d) => estAClasser(d.statut_affichage) && !d.facture_id)
    .map((d) => ({
      id: d.id,
      numero: d.numero,
      statut_affichage: d.statut_affichage,
      total_ht: Number(d.total_ht),
      date_emission: d.date_emission,
      date_validite: d.date_validite,
      client_nom: (d.client as { nom: string } | null)?.nom ?? null,
    }));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 max-md:hidden">
          <Link href="/devis">
            <ArrowLeft className="size-4" />
            Retour aux devis
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Devis à classer</h1>
        <p className="text-sm text-muted-foreground">
          {devis.length} devis sans suite. « Signé » si le client a accepté en vrai, « Refusé » pour le sortir des chiffres, « À refaire » pour repartir d&apos;une copie.
        </p>
      </div>
      <DevisAClasserListe devis={devis} />
    </div>
  );
}
