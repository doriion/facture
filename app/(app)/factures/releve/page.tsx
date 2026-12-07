import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { donneesReleve } from "@/lib/actions/releve";
import { ReleveDonneurOrdre } from "@/components/factures/releve-donneur-ordre";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Relevé donneur d'ordre — NG Gestion" };

/**
 * Relevé mensuel : les interventions faites pour un donneur d'ordre
 * (Air Eco Clim…) partent en une seule facture, une ligne par
 * intervention. On coche, on vérifie les prix, on crée la facture.
 */
export default async function RelevePage(props: { searchParams: Promise<{ donneur?: string }> }) {
  const { donneur } = await props.searchParams;
  const donnees = await donneesReleve(donneur ?? null);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 max-md:hidden">
          <Link href="/factures">
            <ArrowLeft className="size-4" />
            Retour aux factures
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Relevé donneur d&apos;ordre</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Les tournées faites pour une société se facturent au mois : une facture, une ligne par intervention. Cochez, vérifiez les prix, créez la facture ; elle s&apos;ouvre ensuite pour relecture et envoi.
        </p>
      </div>
      <ReleveDonneurOrdre donnees={donnees} />
    </div>
  );
}
