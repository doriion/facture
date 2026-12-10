import { FileWarning } from "lucide-react";

import { getPlanningParToken } from "@/lib/planning/public";
import { DemandePlanningForm } from "@/components/planning/demande-planning-form";
import { LogoMarque } from "@/components/logo-marque";

export const metadata = {
  title: "Planning",
  // Page accessible par lien : jamais indexée.
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

/**
 * Page PUBLIQUE de planning partagé (aucun compte) : jours libres et
 * occupés de l'artisan, sans nom de client ni adresse. Le visiteur
 * choisit des jours libres et indique ses horaires ; la demande attend
 * la réponse de l'artisan. Le jeton est résolu côté serveur.
 */
export default async function PlanningPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const planning = await getPlanningParToken(token);

  if (planning.etat !== "ok") {
    const indisponible = planning.etat === "indisponible";
    return (
      <Coquille>
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <FileWarning className="size-10 text-muted-foreground" />
          <h1 className="text-lg font-semibold">{indisponible ? "Service momentanément indisponible" : "Lien invalide"}</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            {indisponible
              ? "Impossible d'afficher le planning pour le moment. Réessayez dans quelques minutes : votre lien reste valable."
              : "Ce lien de planning n'existe pas ou a été désactivé. Demandez un nouveau lien à votre contact."}
          </p>
        </div>
      </Coquille>
    );
  }

  return (
    <Coquille>
      <div className="space-y-5">
        <div>
          <p className="text-sm text-muted-foreground">{planning.prestataireNom}</p>
          <h1 className="text-xl font-bold tracking-tight">Réserver des jours</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Touchez les jours libres qui vous arrangent, puis envoyez. {planning.prestataireNom} vous confirme ensuite.
          </p>
        </div>
        <DemandePlanningForm
          token={token}
          jours={planning.jours}
          joursTravailles={planning.joursTravailles}
          creneaux={planning.creneaux}
          prestataireNom={planning.prestataireNom}
          couleurProposee={planning.couleurProposee}
        />
      </div>
    </Coquille>
  );
}

function Coquille({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-start justify-center bg-muted/40 px-4 py-8">
      <div className="w-full max-w-2xl space-y-4">
        <div className="flex items-center justify-center gap-2">
          <LogoMarque taille={28} />
        </div>
        <div className="rounded-2xl border bg-background p-5 shadow-sm sm:p-6">{children}</div>
      </div>
    </main>
  );
}
