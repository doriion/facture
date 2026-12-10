"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { repondreDemandesPlanningAction, type DemandeEnAttente } from "@/lib/actions/planning-partage";
import { libelleJour } from "@/lib/agenda-vues";
import { heureLisible } from "@/lib/visite-entretien";
import { Button } from "@/components/ui/button";

/**
 * Demandes reçues par le lien de planning partagé, regroupées par
 * envoi : accepter crée les rendez-vous dans l'agenda, refuser rend
 * les jours libres. Rien ne s'affiche sans demande en attente.
 */
export function DemandesPlanningPanel({ demandes }: { demandes: DemandeEnAttente[] }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  if (demandes.length === 0) return null;

  const lots = new Map<string, DemandeEnAttente[]>();
  for (const d of demandes) lots.set(d.lot_id, [...(lots.get(d.lot_id) ?? []), d]);

  const repondre = (ids: string[], reponse: "acceptee" | "refusee") =>
    demarrer(async () => {
      const res = await repondreDemandesPlanningAction(ids, reponse);
      if (!res.ok) {
        toast.error("Réponse non enregistrée", { description: res.error });
        return;
      }
      toast.success(
        reponse === "acceptee"
          ? `${res.data > 1 ? `${res.data} rendez-vous ajoutés` : "Rendez-vous ajouté"} à l'agenda`
          : "Demande refusée : le jour redevient libre sur le lien",
      );
      router.refresh();
    });

  return (
    <section className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30" aria-label="Demandes de jours">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <CalendarPlus className="size-4 text-amber-700 dark:text-amber-400" />
        {demandes.length > 1 ? `${demandes.length} jours demandés` : "1 jour demandé"} par le lien de planning
      </h2>
      {[...lots.values()].map((lot) => {
        const premier = lot[0]!;
        // Un chantier commun s'affiche en tête ; sinon chaque jour porte le sien.
        const memeChantier = lot.every((d) => d.chantier === premier.chantier && d.adresse === premier.adresse);
        return (
          <div key={premier.lot_id} className="space-y-2 rounded-md border bg-background p-3 text-sm">
            <div className="flex items-start gap-2">
              {premier.couleur && <span className="mt-1 size-3.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: premier.couleur }} aria-hidden />}
              <div className="min-w-0">
                <p className="font-medium">
                  {premier.demandeur_nom}
                  {memeChantier && premier.chantier && <span className="font-normal"> — {premier.chantier}</span>}
                </p>
                {((memeChantier && premier.adresse) || premier.message || premier.demandeur_contact) && (
                  <p className="text-muted-foreground">{[memeChantier ? premier.adresse : null, premier.message, premier.demandeur_contact].filter(Boolean).join(" · ")}</p>
                )}
              </div>
            </div>
            <ul className="space-y-1.5">
              {lot.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{libelleJour(d.date_jour)}</span>{" "}
                    <span className="tabular-nums text-muted-foreground">
                      {heureLisible(d.heure_debut)} – {heureLisible(d.heure_fin)}
                    </span>
                    {!memeChantier && (d.chantier || d.adresse) && (
                      <span className="block text-muted-foreground">{[d.chantier, d.adresse].filter(Boolean).join(" · ")}</span>
                    )}
                  </span>
                  <Button size="sm" onClick={() => repondre([d.id], "acceptee")} disabled={enCours}>
                    {enCours ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    Accepter
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => repondre([d.id], "refusee")} disabled={enCours}>
                    <X className="size-4" />
                    Refuser
                  </Button>
                </li>
              ))}
            </ul>
            {lot.length > 1 && (
              <Button size="sm" variant="secondary" onClick={() => repondre(lot.map((d) => d.id), "acceptee")} disabled={enCours}>
                <Check className="size-4" />
                Tout accepter ({lot.length} jours)
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}
