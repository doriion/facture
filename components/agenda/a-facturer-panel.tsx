"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, ChevronDown, ChevronRight, Link2, Loader2, Receipt, XCircle } from "lucide-react";
import { toast } from "sonner";

import { appelerAction } from "@/lib/appel-action";

import type { AFacturerItem, ReleveEnAttente } from "@/lib/actions/agenda";
import { setInterventionAFacturerAction } from "@/lib/actions/interventions";
import { rattacherInterventionsAuDonneurAction } from "@/lib/actions/releve";
import { LABELS_TYPE_INTERVENTION } from "@/lib/validations/intervention";
import { formatDateFr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ClientARenseignerBadge } from "@/components/agenda/evenement-commun";

const VISIBLES_PAR_DEFAUT = 5;
/** Replié ou déplié, mémorisé sur l'appareil : le panneau ne prend plus l'écran à chaque ouverture. */
const CLE_OUVERT = "facture-ae:a-facturer-ouvert";

/**
 * Panneau « À facturer » (PC) : toutes les interventions passées sans
 * facture ni « rien à facturer », quel que soit le mois affiché, avec
 * deux actions par ligne — créer la facture, ou dire que cette entrée
 * n'a rien à facturer. Les RDV iPhone à rattacher ont leur bouton.
 */
export function AFacturerPanel({
  items,
  nbExternal,
  onRattacher,
  className,
  releves = [],
  donneurs = [],
}: {
  items: AFacturerItem[];
  nbExternal: number;
  onRattacher: () => void;
  className?: string;
  /** Interventions des donneurs d'ordre en attente de relevé mensuel. */
  releves?: ReleveEnAttente[];
  /** Sociétés donneuses d'ordre : « Pour AIR ECO CLIM » envoie les lignes cochées sur leur relevé. */
  donneurs?: Array<{ id: string; nom: string }>;
}) {
  const router = useRouter();
  // Replié par défaut : un rappel d'une ligne, le détail sur demande.
  const [ouvert, setOuvertEtat] = useState(false);
  const [tout, setTout] = useState(false);
  useEffect(() => {
    try {
      setOuvertEtat(localStorage.getItem(CLE_OUVERT) === "1");
    } catch {
      // stockage indisponible : replié
    }
  }, []);
  function setOuvert(fn: (v: boolean) => boolean) {
    setOuvertEtat((v) => {
      const suivant = fn(v);
      try {
        localStorage.setItem(CLE_OUVERT, suivant ? "1" : "0");
      } catch {
        // ignoré
      }
      return suivant;
    });
  }
  const [pending, setPending] = useState<string | null>(null);
  // Lignes cochées pour un rattachement groupé à un donneur d'ordre.
  const [cochees, setCochees] = useState<Set<string>>(new Set());
  useEffect(() => setCochees(new Set()), [items]);
  // Lignes retirées tout de suite (optimiste) ; remises si le serveur refuse.
  const [retirees, setRetirees] = useState<Set<string>>(new Set());
  useEffect(() => setRetirees(new Set()), [items]);
  const restantes = items.filter((it) => !retirees.has(it.id));

  if (restantes.length === 0 && nbExternal === 0 && releves.length === 0) return null;

  async function rienAFacturer(it: AFacturerItem) {
    setPending(it.id);
    setRetirees((s) => new Set(s).add(it.id));
    const res = await appelerAction(() => setInterventionAFacturerAction(it.id, false));
    setPending(null);
    if (!res.ok) {
      setRetirees((s) => {
        const n = new Set(s);
        n.delete(it.id);
        return n;
      });
      toast.error("Modification refusée", { description: res.error });
      return;
    }
    toast.success("Marquée « rien à facturer »", {
      description: "Modifiable depuis la fiche ou le détail de l'évènement.",
    });
    router.refresh();
  }

  async function pourDonneur(donneur: { id: string; nom: string }) {
    const ids = [...cochees].filter((id) => restantes.some((it) => it.id === id));
    if (ids.length === 0) return;
    setPending("donneur");
    const res = await appelerAction(() => rattacherInterventionsAuDonneurAction(ids, donneur.id));
    setPending(null);
    if (!res.ok) {
      toast.error("Rattachement refusé", { description: res.error });
      return;
    }
    setRetirees((s) => new Set([...s, ...ids]));
    setCochees(new Set());
    toast.success(`${res.data.nb} intervention${res.data.nb > 1 ? "s" : ""} pour ${donneur.nom}`, {
      description: "Elles passent sur le relevé mensuel, plus dans « à facturer ».",
    });
    router.refresh();
  }

  const nbCochees = [...cochees].filter((id) => restantes.some((it) => it.id === id)).length;
  const visibles = tout ? restantes : restantes.slice(0, VISIBLES_PAR_DEFAUT);

  return (
    <div
      className={cn(
        "rounded-md border border-amber-300 bg-amber-50 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100",
        className,
      )}
    >
      <div className="flex items-center gap-2 px-3 py-1.5">
        <button
          type="button"
          onClick={() => setOuvert((v) => !v)}
          aria-expanded={ouvert}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span className="truncate font-medium">
            {restantes.length === 0 && nbExternal === 0 && releves.length > 0 && "Relevés à préparer"}
            {restantes.length > 0 && (
              <>
                {restantes.length} intervention{restantes.length > 1 ? "s" : ""} à facturer
              </>
            )}
            {restantes.length > 0 && nbExternal > 0 && " · "}
            {nbExternal > 0 && <>{nbExternal} RDV iPhone à rattacher</>}
            {releves.map((r) => (
              <span key={r.donneur_id} className="font-normal opacity-80">
                {" · "}
                {r.donneur_nom} : {r.nb} sur le relevé
              </span>
            ))}
          </span>
          {ouvert ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
        </button>
        {releves.slice(0, 1).map((r) => (
          <Button key={r.donneur_id} asChild size="sm" variant="outline" className="h-7 shrink-0 bg-background px-2 text-xs">
            <Link href={`/factures/releve?donneur=${r.donneur_id}`}>
              <Receipt className="size-3.5" />
              Relevé
            </Link>
          </Button>
        ))}
      </div>

      {ouvert && (
        <div className="max-h-72 space-y-1 overflow-y-auto border-t border-amber-200 px-3 py-2 dark:border-amber-800">
          {releves.length > 1 &&
            releves.slice(1).map((r) => (
              <div key={r.donneur_id} className="flex items-center gap-2 py-1 text-xs">
                <Building2 className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{r.donneur_nom}</span> · {r.nb} intervention{r.nb > 1 ? "s" : ""} depuis le {formatDateFr(r.depuis)}
                </span>
                <Button asChild size="sm" variant="outline" className="h-7 bg-background px-2 text-xs">
                  <Link href={`/factures/releve?donneur=${r.donneur_id}`}>Relevé</Link>
                </Button>
              </div>
            ))}
          {visibles.length > 0 && (
            <ul className="divide-y divide-amber-200 dark:divide-amber-800">
              {visibles.map((it) => (
                <li key={it.id} className="flex items-center gap-x-2 py-1.5 text-xs">
                  {donneurs.length > 0 && (
                    <input
                      type="checkbox"
                      className="size-3.5 shrink-0 accent-primary"
                      aria-label={`Choisir : ${it.description || it.type}`}
                      checked={cochees.has(it.id)}
                      onChange={(ev) =>
                        setCochees((s) => {
                          const n = new Set(s);
                          if (ev.target.checked) n.add(it.id);
                          else n.delete(it.id);
                          return n;
                        })
                      }
                    />
                  )}
                  <span className="w-20 shrink-0 tabular-nums">{formatDateFr(it.date_intervention)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">
                      {it.description ||
                        LABELS_TYPE_INTERVENTION[it.type as keyof typeof LABELS_TYPE_INTERVENTION] ||
                        it.type}
                    </span>
                    {it.client_nom ? (
                      <span className="opacity-80"> · {it.client_nom}</span>
                    ) : (
                      <span className="ml-2 inline-block align-middle"><ClientARenseignerBadge /></span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Button asChild size="sm" variant="outline" className="h-7 bg-background px-2 text-xs">
                      <Link href={`/interventions/${it.id}/cloture`}>
                        <Receipt className="size-3.5" />
                        Clôturer
                      </Link>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      title="Rien à facturer pour cette entrée (déplacement, outils, perso…)"
                      aria-label="Rien à facturer"
                      disabled={pending === it.id}
                      onClick={() => rienAFacturer(it)}
                    >
                      {pending === it.id ? <Loader2 className="size-3.5 animate-spin" /> : <XCircle className="size-3.5" />}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {restantes.length > VISIBLES_PAR_DEFAUT && (
              <button
                type="button"
                onClick={() => setTout((v) => !v)}
                className="text-xs underline-offset-2 hover:underline"
              >
                {tout ? "Réduire" : `Voir tout (${restantes.length})`}
              </button>
            )}
            {/* Tournée faite pour une société : les lignes cochées partent
                sur son relevé mensuel au lieu d'une facture chacune. */}
            {donneurs.length > 0 && restantes.length > 0 && (
              <span className="ml-auto flex flex-wrap items-center gap-1 text-xs">
                {nbCochees > 0 ? `${nbCochees} cochée${nbCochees > 1 ? "s" : ""} :` : "Cochez des lignes, puis :"}
                {donneurs.map((d) => (
                  <Button
                    key={d.id}
                    size="sm"
                    variant="outline"
                    className="h-7 bg-background px-2 text-xs"
                    disabled={nbCochees === 0 || pending === "donneur"}
                    onClick={() => pourDonneur(d)}
                  >
                    {pending === "donneur" ? <Loader2 className="size-3.5 animate-spin" /> : <Building2 className="size-3.5" />}
                    Pour {d.nom}
                  </Button>
                ))}
              </span>
            )}
          </div>
          {nbExternal > 0 && (
            <Button size="sm" variant="outline" className="bg-background" onClick={onRattacher}>
              <Link2 className="size-4" />
              {nbExternal > 1 ? `Rattacher les ${nbExternal} RDV iPhone` : "Rattacher le RDV iPhone"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
