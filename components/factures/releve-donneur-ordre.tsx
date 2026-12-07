"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, Link2, Loader2, UserX } from "lucide-react";
import { toast } from "sonner";

import { creerReleveAction, rattacherSansClientAuDonneurAction, retirerDuReleveAction, type DonneesReleve, type LigneReleve } from "@/lib/actions/releve";
import { appelerAction } from "@/lib/appel-action";
import { formatDateFr, formatEuros } from "@/lib/format";
import { libelleMois, regrouperParMois, totalReleve } from "@/lib/releve";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Etat = LigneReleve & { retenue: boolean; prix: string };

const clePrix = (donneurId: string) => `facture-ae:releve-prix:${donneurId}`;

function lirePrixMemorise(donneurId: string): string {
  try {
    return localStorage.getItem(clePrix(donneurId)) ?? "";
  } catch {
    return "";
  }
}

export function ReleveDonneurOrdre({ donnees }: { donnees: DonneesReleve }) {
  const router = useRouter();
  const donneur = donnees.donneur;
  const [prixDefaut, setPrixDefaut] = useState("");
  const [lignes, setLignes] = useState<Etat[]>([]);
  const [envoi, setEnvoi] = useState<"facture" | "rattacher" | string | null>(null);

  // Prix par défaut mémorisé par donneur d'ordre (sur l'appareil).
  useEffect(() => {
    if (!donneur) return;
    const memo = lirePrixMemorise(donneur.id);
    setPrixDefaut(memo);
    setLignes(donnees.lignes.map((l) => ({ ...l, retenue: true, prix: memo })));
  }, [donneur, donnees.lignes]);

  function appliquerPrixDefaut(valeur: string) {
    setPrixDefaut(valeur);
    if (donneur) {
      try {
        localStorage.setItem(clePrix(donneur.id), valeur);
      } catch {
        // stockage indisponible : sans conséquence
      }
    }
    setLignes((cur) => cur.map((l) => ({ ...l, prix: valeur })));
  }
  function maj(id: string, patch: Partial<Etat>) {
    setLignes((cur) => cur.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  const nombre = (s: string) => Number(String(s).replace(",", "."));

  const groupes = useMemo(() => regrouperParMois(lignes), [lignes]);
  const retenues = lignes.filter((l) => l.retenue);
  const total = totalReleve(retenues.map((l) => ({ prix_unitaire_ht: nombre(l.prix), retenue: true })));
  const prixManquants = retenues.filter((l) => !Number.isFinite(nombre(l.prix)) || l.prix.trim() === "").length;

  async function retirer(l: Etat) {
    setEnvoi(l.id);
    const res = await appelerAction(() => retirerDuReleveAction(l.id));
    setEnvoi(null);
    if (!res.ok) return void toast.error("Impossible", { description: res.error });
    setLignes((cur) => cur.filter((x) => x.id !== l.id));
    toast.success("Retirée du relevé", { description: "Elle redevient une intervention à facturer directement." });
  }

  async function rattacher() {
    if (!donneur) return;
    setEnvoi("rattacher");
    const res = await appelerAction(() => rattacherSansClientAuDonneurAction(donneur.id));
    setEnvoi(null);
    if (!res.ok) return void toast.error("Impossible", { description: res.error });
    toast.success(`${res.data.nb} intervention${res.data.nb > 1 ? "s" : ""} rattachée${res.data.nb > 1 ? "s" : ""} à ${donneur.nom}`);
    router.refresh();
  }

  async function creer() {
    if (!donneur || retenues.length === 0) return;
    if (prixManquants > 0) return void toast.error("Prix manquants", { description: `${prixManquants} ligne${prixManquants > 1 ? "s" : ""} sans prix : renseignez le prix par défaut ou ligne par ligne.` });
    setEnvoi("facture");
    const res = await appelerAction(() =>
      creerReleveAction({ donneurId: donneur.id, lignes: retenues.map((l) => ({ interventionId: l.id, designation: l.designation, prix_unitaire_ht: Math.round(nombre(l.prix) * 100) / 100 })) }),
    );
    setEnvoi(null);
    if (!res.ok) return void toast.error("Création impossible", { description: res.error });
    toast.success(`Facture ${res.data.numero} créée`, { description: `${res.data.nb} intervention${res.data.nb > 1 ? "s" : ""} · ${formatEuros(total)}. Relisez-la, puis envoyez-la.` });
    router.push(`/factures/${res.data.factureId}`);
  }

  if (donnees.donneurs.length === 0) {
    return (
      <Card>
        <CardContent className="space-y-3 pt-6 text-sm">
          <p>Aucun donneur d&apos;ordre pour l&apos;instant. Cochez « Donneur d&apos;ordre » sur la fiche de la société concernée (client professionnel), ou créez-la depuis l&apos;écran « Saisir une tournée ».</p>
          <Button asChild variant="outline">
            <Link href="/clients">Ouvrir les clients</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4" />
            {donneur?.nom}
          </CardTitle>
          <CardDescription>
            {lignes.length === 0 ? "Aucune intervention en attente de relevé." : `${lignes.length} intervention${lignes.length > 1 ? "s" : ""} en attente, de ${formatDateFr(lignes[0]!.date_intervention)} à ${formatDateFr(lignes[lignes.length - 1]!.date_intervention)}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {donnees.donneurs.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="r-donneur">Donneur d&apos;ordre</Label>
              <Select value={donneur?.id} onValueChange={(v) => router.push(`/factures/releve?donneur=${v}`)}>
                <SelectTrigger id="r-donneur">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {donnees.donneurs.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.nom}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="r-prix">Prix HT par intervention (appliqué à toutes, modifiable ligne par ligne)</Label>
            <Input id="r-prix" inputMode="decimal" value={prixDefaut} onChange={(e) => appliquerPrixDefaut(e.target.value)} placeholder="ex. 45" />
          </div>
        </CardContent>
      </Card>

      {donnees.sansClient > 0 && donneur && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          <span className="flex items-center gap-2">
            <UserX className="size-4 shrink-0" />
            {donnees.sansClient} intervention{donnees.sansClient > 1 ? "s" : ""} passée{donnees.sansClient > 1 ? "s" : ""} sans client ni donneur d&apos;ordre.
          </span>
          <Button size="sm" variant="outline" className="bg-background" onClick={rattacher} disabled={envoi !== null}>
            {envoi === "rattacher" ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
            Les rattacher à {donneur.nom}
          </Button>
        </div>
      )}

      {groupes.map((g) => {
        const toutes = g.items.every((l) => l.retenue);
        return (
          <section key={g.mois} className="overflow-hidden rounded-lg border bg-card">
            <header className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="size-4 accent-primary" checked={toutes} onChange={(e) => setLignes((cur) => cur.map((l) => (l.date_intervention.startsWith(g.mois) ? { ...l, retenue: e.target.checked } : l)))} />
                {libelleMois(g.mois)}
              </label>
              <span className="text-xs text-muted-foreground">
                {g.items.filter((l) => l.retenue).length}/{g.items.length}
              </span>
            </header>
            <ul className="divide-y">
              {g.items.map((l) => (
                <li key={l.id} className={`flex items-start gap-2 px-3 py-2 ${l.retenue ? "" : "opacity-50"}`}>
                  <input type="checkbox" className="mt-2.5 size-4 accent-primary" checked={l.retenue} onChange={(e) => maj(l.id, { retenue: e.target.checked })} aria-label="Retenir" />
                  <div className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-[1fr_7rem]">
                    <Input value={l.designation} onChange={(e) => maj(l.id, { designation: e.target.value })} aria-label="Libellé" className="text-sm" />
                    <div className="relative">
                      <Input inputMode="decimal" value={l.prix} onChange={(e) => maj(l.id, { prix: e.target.value })} aria-label="Prix HT" className="pr-7 text-right" placeholder="prix" />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">€</span>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="icon" title="Pas pour ce donneur d'ordre : à facturer directement" aria-label="Retirer du relevé" onClick={() => retirer(l)} disabled={envoi !== null}>
                    {envoi === l.id ? <Loader2 className="size-4 animate-spin" /> : <UserX className="size-4 text-muted-foreground" />}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {lignes.length > 0 && (
        <div className="sticky bottom-20 flex items-center justify-between gap-3 rounded-lg border bg-background p-3 shadow-sm md:bottom-4">
          <div className="text-sm">
            <div className="font-semibold">{formatEuros(total)} HT</div>
            <div className="text-xs text-muted-foreground">
              {retenues.length} ligne{retenues.length > 1 ? "s" : ""}
              {prixManquants > 0 ? ` · ${prixManquants} sans prix` : ""}
            </div>
          </div>
          <Button size="lg" onClick={creer} disabled={envoi !== null || retenues.length === 0}>
            {envoi === "facture" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            Créer la facture
          </Button>
        </div>
      )}
    </div>
  );
}
