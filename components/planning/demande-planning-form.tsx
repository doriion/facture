"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { depuisYmd, libelleJour, libelleMois } from "@/lib/agenda-vues";
import { LABELS_JOURS } from "@/lib/horaires-visites";
import { MAX_JOURS_PAR_DEMANDE, type JourPlanning } from "@/lib/planning-partage";
import { heureLisible } from "@/lib/visite-entretien";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const plageCourte = (p: { debut: string; fin: string }) =>
  `${heureLisible(p.debut)}–${heureLisible(p.fin)}`.replace(/ /g, "");

/**
 * Page publique : calendrier des jours travaillés (libre, occupé, déjà
 * demandé, férié) et formulaire de demande. Les jours libres se
 * cochent ; les horaires et le nom valent pour tous les jours cochés.
 */
export function DemandePlanningForm({
  token,
  jours,
  joursTravailles,
  journee,
  prestataireNom,
}: {
  token: string;
  jours: JourPlanning[];
  joursTravailles: number[];
  journee: { debut: string; fin: string };
  prestataireNom: string;
}) {
  const router = useRouter();
  const [choisis, setChoisis] = useState<string[]>([]);
  const [debut, setDebut] = useState(journee.debut);
  const [fin, setFin] = useState(journee.fin);
  const [nom, setNom] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [envoyes, setEnvoyes] = useState<string[] | null>(null);

  const mois = useMemo(() => {
    const groupes: Array<{ cle: string; jours: JourPlanning[] }> = [];
    for (const j of jours) {
      const cle = j.date.slice(0, 7);
      const dernier = groupes[groupes.length - 1];
      if (dernier?.cle === cle) dernier.jours.push(j);
      else groupes.push({ cle, jours: [j] });
    }
    return groupes;
  }, [jours]);

  const colonne = (date: string) => {
    const d = depuisYmd(date).getDay();
    return joursTravailles.indexOf(d === 0 ? 7 : d) + 1;
  };

  function basculer(date: string) {
    setEnvoyes(null);
    setChoisis((c) => {
      if (c.includes(date)) return c.filter((x) => x !== date);
      if (c.length >= MAX_JOURS_PAR_DEMANDE) {
        toast.error(`${MAX_JOURS_PAR_DEMANDE} jours au plus par demande.`);
        return c;
      }
      return [...c, date].sort();
    });
  }

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (envoi || choisis.length === 0) return;
    if (debut >= fin) {
      toast.error("L'heure de fin doit suivre l'heure de début.");
      return;
    }
    setEnvoi(true);
    try {
      const res = await fetch(`/api/public/planning/${encodeURIComponent(token)}/demander`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jours: choisis, debut, fin, nom, contact, message }),
      });
      const corps = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !corps.ok) {
        toast.error(corps.error ?? "La demande n'a pas pu être enregistrée.");
        if (res.status === 409) {
          setChoisis([]);
          router.refresh();
        }
        return;
      }
      setEnvoyes(choisis);
      setChoisis([]);
      setMessage("");
      router.refresh();
    } catch {
      toast.error("Erreur réseau — vérifiez votre connexion et réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="space-y-5">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded border-2 border-primary bg-background" />
          Libre, à choisir
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded border bg-muted" />
          Occupé
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded border border-amber-400 bg-amber-100 dark:border-amber-700 dark:bg-amber-950" />
          Déjà demandé
        </li>
      </ul>

      {envoyes && (
        <div className="flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm" role="status">
          <CalendarCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            <span className="font-medium">Demande envoyée.</span> {envoyes.map((j) => libelleJour(j)).join(", ")} :{" "}
            {prestataireNom} vous confirme {envoyes.length > 1 ? "ces jours" : "ce jour"} dès que possible.
          </p>
        </div>
      )}

      {mois.map((m) => (
        <section key={m.cle} className="space-y-1.5">
          <h2 className="text-sm font-semibold">{libelleMois(`${m.cle}-01`)}</h2>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${joursTravailles.length}, minmax(0, 1fr))` }}>
            {joursTravailles.map((j) => (
              <div key={j} className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {LABELS_JOURS[j]!.slice(0, 3)}
              </div>
            ))}
            {m.jours.map((j) => {
              const numero = Number(j.date.slice(8, 10));
              const style = { gridColumnStart: colonne(j.date) };
              const base = "flex min-h-16 min-w-0 flex-col gap-0.5 rounded-md border p-1.5 text-left";
              if (j.etat === "libre") {
                const coche = choisis.includes(j.date);
                return (
                  <button
                    key={j.date}
                    type="button"
                    style={style}
                    onClick={() => basculer(j.date)}
                    aria-pressed={coche}
                    aria-label={`${libelleJour(j.date)}, libre`}
                    className={`${base} cursor-pointer border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      coche ? "border-primary bg-primary text-primary-foreground" : "border-primary/60 bg-background hover:bg-primary/5"
                    }`}
                  >
                    <span className="text-base font-bold leading-none">{numero}</span>
                    <span className={`text-xs font-medium ${coche ? "" : "text-primary"}`}>{coche ? "Choisi" : "Libre"}</span>
                  </button>
                );
              }
              const demande = j.etat === "demande";
              return (
                <div
                  key={j.date}
                  style={style}
                  className={`${base} ${
                    demande
                      ? "border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <span className="text-base font-bold leading-none">{numero}</span>
                  <span className="break-words text-[11px] leading-tight">
                    {demande
                      ? "Déjà demandé"
                      : j.etat === "ferie"
                        ? "Férié"
                        : j.plages.length > 0
                          ? j.plages.map(plageCourte).join(" · ")
                          : "Occupé"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <form onSubmit={envoyer} className="sticky bottom-0 -mx-5 space-y-3 border-t bg-background px-5 py-4 sm:-mx-6 sm:px-6">
        <p className="text-sm font-semibold">
          {choisis.length === 0
            ? "Aucun jour choisi : touchez un jour libre."
            : `${choisis.length > 1 ? `${choisis.length} jours choisis` : "1 jour choisi"} : ${choisis.map((j) => libelleJour(j)).join(", ")}`}
        </p>
        {choisis.length > 0 && (
          <>
            <div className="flex flex-wrap gap-3">
              <div className="space-y-1">
                <Label htmlFor="planning-debut">Début</Label>
                <Input id="planning-debut" type="time" className="w-28" value={debut} onChange={(e) => setDebut(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="planning-fin">Fin</Label>
                <Input id="planning-fin" type="time" className="w-28" value={fin} onChange={(e) => setFin(e.target.value)} required />
              </div>
              <div className="min-w-40 flex-1 space-y-1">
                <Label htmlFor="planning-nom">Votre nom ou société</Label>
                <Input id="planning-nom" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} required autoComplete="name" />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="planning-contact">Téléphone ou e-mail (facultatif)</Label>
              <Input id="planning-contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="planning-message">Chantier, lieu ou précision (facultatif)</Label>
              <Textarea
                id="planning-message"
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={500}
                placeholder="Ex : pose d'un bi-split à Meylan."
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={envoi}>
                {envoi ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                Envoyer la demande
              </Button>
              <Button type="button" variant="outline" onClick={() => setChoisis([])} disabled={envoi}>
                Annuler
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
