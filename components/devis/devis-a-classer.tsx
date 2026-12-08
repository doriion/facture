"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, ThumbsDown } from "lucide-react";
import { toast } from "sonner";

import { setDevisStatutAction } from "@/lib/actions/devis";
import { appelerAction } from "@/lib/appel-action";
import { formatDateFr, formatEuros } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StatutBadgeDevis } from "@/components/devis/statut-badge";

export type DevisAClasser = {
  id: string;
  numero: string;
  statut_affichage: string;
  total_ht: number;
  date_emission: string;
  date_validite: string | null;
  client_nom: string | null;
};

/**
 * Devis expirés ou sans réponse, à classer en un tap : signé en vrai
 * (accepté), refusé, ou à refaire (nouveau devis pré-rempli, l'ancien
 * reste à classer tant qu'on ne l'a pas dit refusé).
 */
export function DevisAClasserListe({ devis }: { devis: DevisAClasser[] }) {
  const router = useRouter();
  const [traites, setTraites] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<string | null>(null);
  const restants = devis.filter((d) => !traites.has(d.id));

  async function classer(d: DevisAClasser, statut: "accepte" | "refuse", libelle: string) {
    setPending(d.id);
    const res = await appelerAction(() => setDevisStatutAction(d.id, statut));
    setPending(null);
    if (!res.ok) return void toast.error("Classement refusé", { description: res.error });
    setTraites((s) => new Set(s).add(d.id));
    toast.success(`${d.numero} : ${libelle}`);
    router.refresh();
  }

  if (restants.length === 0) {
    return <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">Tous les devis sont classés. Rien à faire.</p>;
  }

  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
      {restants.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 text-sm">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/devis/${d.id}`} className="font-medium hover:underline">
                {d.numero}
              </Link>
              <StatutBadgeDevis statut={d.statut_affichage} />
            </div>
            <p className="text-xs text-muted-foreground">
              {d.client_nom ?? "Sans client"} · {formatEuros(d.total_ht)} · envoyé le {formatDateFr(d.date_emission)}
              {d.date_validite ? ` · valable jusqu'au ${formatDateFr(d.date_validite)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => classer(d, "accepte", "accepté")} disabled={pending !== null}>
              {pending === d.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Signé
            </Button>
            <Button size="sm" variant="outline" onClick={() => classer(d, "refuse", "refusé")} disabled={pending !== null}>
              <ThumbsDown className="size-4" />
              Refusé
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/devis/nouveau?source=${d.id}`}>
                <Copy className="size-4" />
                À refaire
              </Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
