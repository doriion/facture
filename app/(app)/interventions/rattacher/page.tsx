import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { listClients, listDonneursOrdre } from "@/lib/actions/clients";
import { interventionsSansClient } from "@/lib/actions/interventions";
import { RattacherClients } from "@/components/interventions/rattacher-clients";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Rattacher les clients — NG Gestion" };

/**
 * Les interventions tapées à la volée (« GIRAUD Mathieu — Clim + PAC »)
 * n'ont pas de fiche client : ici le client détecté dans le texte se
 * crée et se rattache d'un tap, pour retrouver ensuite historique,
 * téléphone et itinéraire partout.
 */
export default async function RattacherClientsPage() {
  const [interventions, clients, donneurs] = await Promise.all([interventionsSansClient(), listClients(), listDonneursOrdre()]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 max-md:hidden">
          <Link href="/interventions">
            <ArrowLeft className="size-4" />
            Retour aux interventions
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Rattacher les clients</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Le nom, le téléphone et l&apos;adresse tapés dans le descriptif deviennent une fiche client, rattachée à l&apos;intervention. Une fiche au même nom ou au même numéro est réutilisée, jamais doublée.
        </p>
      </div>
      <RattacherClients interventions={interventions} clients={clients} donneurs={donneurs} />
    </div>
  );
}
