"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Link2, Loader2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { enregistrerClientDetecteAction } from "@/lib/actions/clients-agenda";
import { rattacherClientInterventionAction, type InterventionSansClient } from "@/lib/actions/interventions";
import { appelerAction } from "@/lib/appel-action";
import { adresseDetectee, clientDepuisEvenement, type ClientDetecte } from "@/lib/client-depuis-evenement";
import { clientCorrespondant, type Correspondance } from "@/lib/rattachement-auto";
import { formatDateFr } from "@/lib/format";
import { LABELS_TYPE_INTERVENTION } from "@/lib/validations/intervention";
import type { Database } from "@/types/database";
import { Button } from "@/components/ui/button";
import { ClientPicker } from "@/components/clients/client-picker";

type Client = Database["public"]["Tables"]["clients"]["Row"];
type Ligne = InterventionSansClient & { detecte: ClientDetecte | null; fiche: Correspondance | null };

/**
 * Interventions sans fiche client : pour chacune, le client détecté dans
 * le descriptif (nom, téléphone, adresse) se crée et se rattache d'un
 * tap ; sinon on choisit une fiche existante. « Tout rattacher » traite
 * d'un coup celles où la détection est sûre.
 */
export function RattacherClients({ interventions, clients, donneurs }: { interventions: InterventionSansClient[]; clients: Client[]; donneurs: Array<{ id: string; nom: string }> }) {
  const router = useRouter();
  const [inclureTournees, setInclureTournees] = useState(false);
  const [traitees, setTraitees] = useState<Set<string>>(new Set());
  const [enCours, setEnCours] = useState<string | null>(null);
  const [choixPour, setChoixPour] = useState<string | null>(null);
  const [clientChoisi, setClientChoisi] = useState("");

  const lignes: Ligne[] = useMemo(
    () =>
      interventions
        .filter((i) => inclureTournees || !i.donneur_ordre_id)
        .map((i) => ({ ...i, detecte: clientDepuisEvenement({ title: i.description }), fiche: clientCorrespondant(i.description, clients) })),
    [interventions, inclureTournees, clients],
  );
  const restantes = lignes.filter((l) => !traitees.has(l.id));
  const detectees = restantes.filter((l) => l.fiche || l.detecte);
  const nomDonneur = (id: string | null) => donneurs.find((d) => d.id === id)?.nom ?? "donneur d'ordre";

  async function creerEtRattacher(l: Ligne, silencieux = false): Promise<boolean> {
    // Fiche existante reconnue : rattachement direct, rien n'est créé.
    if (l.fiche) {
      setEnCours(l.id);
      const r = await appelerAction(() => rattacherClientInterventionAction(l.id, l.fiche!.id));
      setEnCours(null);
      if (!r.ok) {
        if (!silencieux) toast.error("Rattachement impossible", { description: r.error });
        return false;
      }
      setTraitees((s) => new Set(s).add(l.id));
      if (!silencieux) toast.success(`Rattachée à ${l.fiche.nom}`);
      return true;
    }
    if (!l.detecte) return false;
    setEnCours(l.id);
    const res = await appelerAction(() => enregistrerClientDetecteAction(l.detecte!, l.id));
    setEnCours(null);
    if (!res.ok) {
      if (!silencieux) toast.error("Rattachement impossible", { description: res.error });
      return false;
    }
    setTraitees((s) => new Set(s).add(l.id));
    if (!silencieux) toast.success(res.data.existant ? `Rattachée à ${res.data.nom} (fiche existante)` : `Client ${res.data.nom} créé et rattaché`);
    return true;
  }

  async function rattacherExistant(l: Ligne) {
    if (!clientChoisi) return;
    setEnCours(l.id);
    const res = await appelerAction(() => rattacherClientInterventionAction(l.id, clientChoisi));
    setEnCours(null);
    if (!res.ok) return void toast.error("Rattachement impossible", { description: res.error });
    setTraitees((s) => new Set(s).add(l.id));
    setChoixPour(null);
    setClientChoisi("");
    toast.success("Intervention rattachée");
  }

  async function toutRattacher() {
    let ok = 0;
    let echecs = 0;
    for (const l of detectees) {
      if (await creerEtRattacher(l, true)) ok += 1;
      else echecs += 1;
    }
    toast.success(`${ok} intervention${ok > 1 ? "s" : ""} rattachée${ok > 1 ? "s" : ""}`, { description: echecs ? `${echecs} en échec, à traiter à la main.` : "Fiches retrouvées (même nom ou même téléphone) ou créées." });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
        <div>
          <span className="font-medium">{restantes.length} intervention{restantes.length > 1 ? "s" : ""} sans client</span>
          <span className="text-muted-foreground"> · {detectees.length} avec un client détecté</span>
          <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" className="size-4 accent-primary" checked={inclureTournees} onChange={(e) => setInclureTournees(e.target.checked)} />
            Inclure les tournées des donneurs d&apos;ordre
          </label>
        </div>
        <Button onClick={toutRattacher} disabled={detectees.length === 0 || enCours !== null}>
          {enCours ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
          Tout rattacher ({detectees.length})
        </Button>
      </div>

      {restantes.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">Toutes les interventions ont un client. Rien à faire.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {restantes.map((l) => (
            <li key={l.id} className="space-y-2 px-3 py-3 text-sm">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/interventions/${l.id}`} className="block text-xs text-muted-foreground hover:underline">
                    {formatDateFr(l.date_intervention)}
                    {l.heure_debut ? ` · ${l.heure_debut.slice(0, 5)}` : ""} · {LABELS_TYPE_INTERVENTION[l.type as keyof typeof LABELS_TYPE_INTERVENTION] ?? l.type}
                    {l.donneur_ordre_id ? ` · ${nomDonneur(l.donneur_ordre_id)}` : ""}
                  </Link>
                  <p className="whitespace-pre-line font-medium">{(l.description ?? "").trim() || "Sans descriptif"}</p>
                  {l.fiche ? (
                    <p className="text-xs text-muted-foreground">
                      Fiche existante : <strong>{l.fiche.nom}</strong> ({l.fiche.par === "telephone" ? "même téléphone" : "même nom"})
                    </p>
                  ) : l.detecte ? (
                    <p className="text-xs text-muted-foreground">
                      Détecté : <strong>{l.detecte.nom}</strong>
                      {l.detecte.telephone ? ` · ${l.detecte.telephone}` : ""}
                      {adresseDetectee(l.detecte) ? ` · ${adresseDetectee(l.detecte)}` : ""}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Aucun client reconnu dans le texte : choisissez une fiche.</p>
                  )}
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label="Ignorer" onClick={() => setTraitees((s) => new Set(s).add(l.id))}>
                  <X className="size-4 text-muted-foreground" />
                </Button>
              </div>
              {choixPour === l.id ? (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-56 flex-1">
                    <ClientPicker clients={clients} value={clientChoisi} onChange={setClientChoisi} id={`client-${l.id}`} />
                  </div>
                  <Button size="sm" onClick={() => rattacherExistant(l)} disabled={!clientChoisi || enCours === l.id}>
                    {enCours === l.id ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
                    Rattacher
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setChoixPour(null)}>
                    Annuler
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {l.fiche ? (
                    <Button size="sm" onClick={() => creerEtRattacher(l)} disabled={enCours !== null}>
                      {enCours === l.id ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
                      Rattacher à {l.fiche.nom}
                    </Button>
                  ) : l.detecte ? (
                    <Button size="sm" onClick={() => creerEtRattacher(l)} disabled={enCours !== null}>
                      {enCours === l.id ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
                      Créer {l.detecte.nom} et rattacher
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => { setChoixPour(l.id); setClientChoisi(""); }}>
                    <Link2 className="size-4" />
                    Fiche existante…
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
