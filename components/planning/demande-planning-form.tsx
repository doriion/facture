"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Check, Loader2, Pencil, Plus, Send, X } from "lucide-react";
import { toast } from "sonner";

import { depuisYmd, libelleJour, libelleMois } from "@/lib/agenda-vues";
import { LABELS_JOURS } from "@/lib/horaires-visites";
import { COULEURS_DEMANDE, MAX_JOURS_PAR_DEMANDE, type Creneau, type DemiJournees, type JourPlanning } from "@/lib/planning-partage";
import { heureLisible } from "@/lib/visite-entretien";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Les trois choix possibles pour un jour : toute la journée (par défaut), le matin, l'après-midi. */
const CRENEAUX: Array<{ cle: Creneau; libelle: string; court: string }> = [
  { cle: "journee", libelle: "Toute la journée", court: "Journée" },
  { cle: "matin", libelle: "Le matin", court: "Matin" },
  { cle: "apres_midi", libelle: "L'après-midi", court: "Après-midi" },
];

const plageCourte = (p: { debut: string; fin: string }) =>
  `${heureLisible(p.debut)}–${heureLisible(p.fin)}`.replace(/ /g, "");

/**
 * Ce que le visiteur a déjà rempli (nom, contact, couleur), gardé sur
 * son téléphone dès qu'il le tape : il ne le retape pas, et sa couleur
 * reste la sienne pour toutes ses demandes suivantes.
 */
const CLE_IDENTITE = "facture-ae:planning-identite";
/** Les demandes qu'il a envoyées (identifiants de lot), pour lui montrer où elles en sont. */
const CLE_LOTS = "facture-ae:planning-lots";

type Identite = { nom: string; contact: string; couleur: string };
const identiteValide = (i: Partial<Identite> | null | undefined): i is Identite =>
  !!i && typeof i.nom === "string" && typeof i.contact === "string" && typeof i.couleur === "string" && /^#[0-9a-f]{6}$/i.test(i.couleur);
type StatutDemande = { lot_id: string; date_jour: string; heure_debut: string; heure_fin: string; statut: string };

function lire<T>(cle: string, defaut: T): T {
  try {
    const brut = localStorage.getItem(cle);
    if (!brut) return defaut;
    const lu = JSON.parse(brut) as T;
    if (Array.isArray(defaut)) return (Array.isArray(lu) ? lu : defaut) as T;
    return { ...defaut, ...lu };
  } catch {
    return defaut;
  }
}
function ecrire(cle: string, valeur: unknown) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // stockage indisponible : on ne mémorise rien
  }
}

const LIBELLE_STATUT: Record<string, { texte: string; classe: string }> = {
  en_attente: { texte: "En attente de réponse", classe: "text-amber-700 dark:text-amber-400" },
  acceptee: { texte: "Confirmé", classe: "text-emerald-700 dark:text-emerald-400" },
  refusee: { texte: "Pas possible, choisissez un autre jour", classe: "text-muted-foreground" },
};

/**
 * Page publique, pensée pour quelqu'un qui n'a pas l'habitude : trois
 * étapes numérotées (les jours, les horaires, qui vous êtes), une
 * couleur à soi, et un seul gros bouton. Le nom, le contact et la
 * couleur sont gardés sur le téléphone ; les demandes envoyées
 * s'affichent avec leur réponse.
 */
export function DemandePlanningForm({
  token,
  jours,
  joursTravailles,
  creneaux,
  prestataireNom,
  couleurProposee = COULEURS_DEMANDE[0]!.hex,
}: {
  token: string;
  jours: JourPlanning[];
  joursTravailles: number[];
  creneaux: DemiJournees;
  prestataireNom: string;
  /** Couleur libre proposée à un nouveau venu (personne en attente ne l'a). */
  couleurProposee?: string;
}) {
  const router = useRouter();
  const [choisis, setChoisis] = useState<string[]>([]);
  /** Créneau de chaque jour choisi ; absent = toute la journée. */
  const [demis, setDemis] = useState<Record<string, Creneau>>({});
  const demiJourneesPossibles = !!creneaux.matin && !!creneaux.apres_midi;
  /** Ce qui se réserve encore sur un jour libre (journée, ou une seule moitié). */
  const libresDe = useMemo(() => new Map(jours.filter((j) => j.etat === "libre").map((j) => [j.date, j.libres ?? ["journee"]])), [jours]);
  const creneauDe = (date: string): Creneau => {
    if (!demiJourneesPossibles) return "journee";
    const libres = libresDe.get(date) ?? ["journee"];
    return demis[date] ?? (libres.includes("journee") ? "journee" : libres[0]!);
  };
  const horairesDe = (date: string) => {
    const c = creneauDe(date);
    return (c === "matin" ? creneaux.matin : c === "apres_midi" ? creneaux.apres_midi : null) ?? creneaux.journee;
  };
  const libelleCourt = (date: string) => CRENEAUX.find((c) => c.cle === creneauDe(date))!.court;
  const [identite, setIdentite] = useState<Identite>({ nom: "", contact: "", couleur: couleurProposee });
  const [identiteConnue, setIdentiteConnue] = useState(false);
  const [identiteChargee, setIdentiteChargee] = useState(false);
  const [modifierIdentite, setModifierIdentite] = useState(false);
  /**
   * Les chantiers de la demande : un seul par défaut, qui vaut pour tous
   * les jours ; on peut en ajouter un pour certains jours (chaque jour
   * choisi appartient à un chantier, le premier sauf indication).
   */
  const [chantiers, setChantiers] = useState<Array<{ id: number; travaux: string; adresse: string }>>([{ id: 1, travaux: "", adresse: "" }]);
  const [affectation, setAffectation] = useState<Record<string, number>>({});
  const chantierDe = (date: string) => (chantiers.some((c) => c.id === affectation[date]) ? affectation[date]! : chantiers[0]!.id);
  const modifierChantier = (id: number, champ: "travaux" | "adresse", valeur: string) =>
    setChantiers((cs) => cs.map((c) => (c.id === id ? { ...c, [champ]: valeur } : c)));
  const ajouterChantier = () => setChantiers((cs) => [...cs, { id: Math.max(...cs.map((c) => c.id)) + 1, travaux: "", adresse: "" }]);
  const retirerChantier = (id: number) => {
    setChantiers((cs) => cs.filter((c) => c.id !== id));
    setAffectation((a) => Object.fromEntries(Object.entries(a).filter(([, cid]) => cid !== id)));
  };
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [envoyes, setEnvoyes] = useState<string[] | null>(null);
  const [mesDemandes, setMesDemandes] = useState<StatutDemande[]>([]);
  /** Demande dont on confirme l'annulation (deuxième touche), ou en cours d'annulation. */
  const [aAnnuler, setAAnnuler] = useState<string | null>(null);
  const [annulation, setAnnulation] = useState(false);

  const chargerStatuts = useCallback(async () => {
    const lots = lire<string[]>(CLE_LOTS, []);
    if (lots.length === 0) return;
    try {
      const res = await fetch(`/api/public/planning/${encodeURIComponent(token)}/demandes?lots=${lots.join(",")}`, { cache: "no-store" });
      const corps = (await res.json()) as { ok: boolean; demandes?: StatutDemande[] };
      if (res.ok && corps.ok) setMesDemandes(corps.demandes ?? []);
    } catch {
      // hors ligne : on garde ce qu'on a
    }
  }, [token]);

  useEffect(() => {
    const id = lire<Identite>(CLE_IDENTITE, { nom: "", contact: "", couleur: couleurProposee });
    if (identiteValide(id)) {
      setIdentite(id);
      // Déjà envoyé une demande avec ce nom : l'étape « qui êtes-vous » est repliée.
      if (id.nom.trim() && lire<string[]>(CLE_LOTS, []).length > 0) setIdentiteConnue(true);
    }
    setIdentiteChargee(true);
    void chargerStatuts();
  }, [chargerStatuts, couleurProposee]);

  // Gardé au fil de la saisie : fermer la page avant d'envoyer ne fait rien perdre.
  useEffect(() => {
    if (identiteChargee) ecrire(CLE_IDENTITE, identite);
  }, [identite, identiteChargee]);

  async function annuler(d: StatutDemande) {
    const cle = `${d.lot_id}-${d.date_jour}`;
    if (aAnnuler !== cle) {
      // Première touche : on demande confirmation sur place, sans fenêtre.
      setAAnnuler(cle);
      return;
    }
    setAnnulation(true);
    try {
      const res = await fetch(`/api/public/planning/${encodeURIComponent(token)}/demandes`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lot_id: d.lot_id, date: d.date_jour }),
      });
      const corps = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !corps.ok) {
        toast.error(corps.error ?? "La demande n'a pas pu être annulée.");
      } else {
        toast.success(`${libelleJour(d.date_jour)} : demande annulée.`);
        setMesDemandes((m) => m.filter((x) => !(x.lot_id === d.lot_id && x.date_jour === d.date_jour)));
        router.refresh();
      }
      void chargerStatuts();
    } catch {
      toast.error("Erreur réseau — vérifiez votre connexion et réessayez.");
    } finally {
      setAnnulation(false);
      setAAnnuler(null);
    }
  }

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
  const mesJours = useMemo(() => new Map(mesDemandes.map((d) => [d.date_jour, d.statut])), [mesDemandes]);

  const colonne = (date: string) => {
    const d = depuisYmd(date).getDay();
    return joursTravailles.indexOf(d === 0 ? 7 : d) + 1;
  };

  function basculer(date: string) {
    setEnvoyes(null);
    setChoisis((c) => {
      if (c.includes(date)) {
        setDemis((d) => {
          const { [date]: _retire, ...reste } = d;
          return reste;
        });
        return c.filter((x) => x !== date);
      }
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
    if (!identite.nom.trim()) {
      toast.error("Indiquez votre nom ou votre société.");
      setModifierIdentite(true);
      return;
    }
    // Les jours pris le matin ou l'après-midi portent leurs horaires ; les autres, la journée.
    const horaires = Object.fromEntries(choisis.filter((j) => creneauDe(j) !== "journee").map((j) => [j, horairesDe(j)]));
    // Le premier chantier vaut pour tous les jours ; les jours d'un autre chantier portent le leur.
    const principal = chantiers[0]!;
    const chantiersParJour = Object.fromEntries(
      choisis
        .filter((j) => chantierDe(j) !== principal.id)
        .map((j) => {
          const c = chantiers.find((x) => x.id === chantierDe(j))!;
          return [j, { chantier: c.travaux, adresse: c.adresse }];
        }),
    );
    setEnvoi(true);
    try {
      const res = await fetch(`/api/public/planning/${encodeURIComponent(token)}/demander`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jours: choisis,
          debut: creneaux.journee.debut,
          fin: creneaux.journee.fin,
          horaires,
          nom: identite.nom,
          contact: identite.contact,
          couleur: identite.couleur,
          chantier: principal.travaux,
          adresse: principal.adresse,
          chantiers: chantiersParJour,
          message,
        }),
      });
      const corps = (await res.json()) as { ok: boolean; error?: string; lot_id?: string; couleur?: string };
      if (!res.ok || !corps.ok) {
        toast.error(corps.error ?? "La demande n'a pas pu être enregistrée.");
        if (res.status === 409) {
          setChoisis([]);
          router.refresh();
        }
        return;
      }
      // La couleur retenue par le serveur (toujours définie) devient la sienne pour la suite.
      const retenue = { ...identite, couleur: corps.couleur && /^#[0-9a-f]{6}$/i.test(corps.couleur) ? corps.couleur.toLowerCase() : identite.couleur };
      setIdentite(retenue);
      ecrire(CLE_IDENTITE, retenue);
      setIdentiteConnue(true);
      setModifierIdentite(false);
      if (corps.lot_id) ecrire(CLE_LOTS, [...lire<string[]>(CLE_LOTS, []), corps.lot_id].slice(-30));
      setEnvoyes(choisis.map((j) => `${libelleJour(j)} (${CRENEAUX.find((c) => c.cle === creneauDe(j))!.libelle.toLowerCase()})`));
      setChoisis([]);
      setDemis({});
      setChantiers([{ id: 1, travaux: "", adresse: "" }]);
      setAffectation({});
      setMessage("");
      router.refresh();
      void chargerStatuts();
    } catch {
      toast.error("Erreur réseau — vérifiez votre connexion et réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  const couleur = identite.couleur;
  const etape = (n: number, titre: string) => (
    <h2 className="flex items-center gap-2 text-base font-semibold">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
      {titre}
    </h2>
  );

  return (
    <div className="space-y-6">
      {envoyes && (
        <div className="flex items-start gap-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 text-sm dark:bg-emerald-950/40" role="status">
          <CalendarCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-base font-semibold">Demande envoyée</p>
            <p>
              {envoyes.join(", ")}.
              <br />
              {prestataireNom} vous répond dès que possible
              {identite.contact.includes("@") ? " : vous recevrez un e-mail." : "."} Vous pouvez revenir sur cette page pour voir la réponse.
            </p>
          </div>
        </div>
      )}

      {mesDemandes.length > 0 && (
        <section className="space-y-2 rounded-xl border bg-muted/40 p-4">
          <h2 className="text-sm font-semibold">Vos demandes</h2>
          <ul className="space-y-1 text-sm">
            {mesDemandes.map((d) => {
              const s = LIBELLE_STATUT[d.statut] ?? LIBELLE_STATUT.en_attente!;
              const cle = `${d.lot_id}-${d.date_jour}`;
              return (
                <li key={cle} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{libelleJour(d.date_jour)}</span>{" "}
                    <span className="text-muted-foreground">
                      {heureLisible(d.heure_debut)} – {heureLisible(d.heure_fin)}
                    </span>
                    <br className="sm:hidden" />
                    <span className={`text-xs font-medium sm:ml-2 ${s.classe}`}>{s.texte}</span>
                  </span>
                  {d.statut === "en_attente" && (
                    <Button
                      type="button"
                      size="sm"
                      variant={aAnnuler === cle ? "destructive" : "outline"}
                      onClick={() => void annuler(d)}
                      onBlur={() => aAnnuler === cle && !annulation && setAAnnuler(null)}
                      disabled={annulation}
                    >
                      {annulation && aAnnuler === cle ? <Loader2 className="size-4 animate-spin" /> : aAnnuler === cle ? <Check className="size-4" /> : null}
                      {aAnnuler === cle ? "Confirmer l'annulation" : "Annuler"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        {etape(1, "Touchez les jours qui vous arrangent")}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-3.5 rounded border-2 border-primary bg-background" />
            Libre
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3.5 rounded" style={{ backgroundColor: couleur }} />
            Choisi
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

        {mois.map((m) => (
          <div key={m.cle} className="space-y-1.5">
            <h3 className="text-sm font-semibold capitalize">{libelleMois(`${m.cle}-01`)}</h3>
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${joursTravailles.length}, minmax(0, 1fr))` }}>
              {joursTravailles.map((j) => (
                <div key={j} className="px-1 text-[0.6875rem] font-medium uppercase tracking-wide text-muted-foreground">
                  {LABELS_JOURS[j]!.slice(0, 3)}
                </div>
              ))}
              {m.jours.map((j) => {
                const numero = Number(j.date.slice(8, 10));
                const style: React.CSSProperties = { gridColumnStart: colonne(j.date) };
                const base = "flex min-h-16 min-w-0 flex-col gap-0.5 rounded-md border p-1.5 text-left";
                const mien = mesJours.get(j.date);
                if (j.etat === "libre") {
                  const coche = choisis.includes(j.date);
                  const moitie = j.libres && !j.libres.includes("journee") ? j.libres[0] : null;
                  const libelleLibre = moitie === "matin" ? "Matin libre" : moitie === "apres_midi" ? "Après-midi libre" : "Libre";
                  return (
                    <button
                      key={j.date}
                      type="button"
                      style={coche ? { ...style, backgroundColor: couleur, borderColor: couleur, color: "#fff" } : style}
                      onClick={() => basculer(j.date)}
                      aria-pressed={coche}
                      aria-label={`${libelleJour(j.date)}, ${libelleLibre.toLowerCase()}`}
                      className={`${base} cursor-pointer border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        coche ? "" : "border-primary/60 bg-background hover:bg-primary/5"
                      }`}
                    >
                      <span className="text-base font-bold leading-none">{numero}</span>
                      <span className={`flex items-center gap-1 text-xs font-medium leading-tight ${coche ? "" : "text-primary"}`}>
                        {coche && creneauDe(j.date) === "journee" && <Check className="size-3 shrink-0" />}
                        <span className="break-words">{coche ? (creneauDe(j.date) === "journee" ? "Choisi" : libelleCourt(j.date)) : libelleLibre}</span>
                      </span>
                    </button>
                  );
                }
                const demande = j.etat === "demande";
                return (
                  <div
                    key={j.date}
                    style={mien ? { ...style, borderColor: couleur } : style}
                    className={`${base} ${
                      demande
                        ? "border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <span className="text-base font-bold leading-none">{numero}</span>
                    <span className="break-words text-[0.6875rem] leading-tight">
                      {mien
                        ? mien === "acceptee"
                          ? "Votre jour"
                          : "Votre demande"
                        : demande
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
          </div>
        ))}
      </section>

      {/* Barre basse d'une ligne : le calendrier reste touchable, le
          formulaire vient après (un grand formulaire collé en bas cachait
          les jours sur un téléphone). */}
      {choisis.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-5 flex items-center gap-3 border-t bg-background px-5 py-3 sm:-mx-6 sm:px-6">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            {choisis.length > 1 ? `${choisis.length} jours choisis` : "1 jour choisi"} : {choisis.map((j) => libelleJour(j)).join(", ")}
          </p>
          <Button type="button" size="lg" onClick={() => document.getElementById("planning-formulaire")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            Continuer
          </Button>
        </div>
      )}

      <form id="planning-formulaire" onSubmit={envoyer} className="space-y-4 scroll-mt-4">
        {choisis.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Touchez d&apos;abord un jour libre dans le calendrier.</p>
        ) : (
          <>
            <p className="text-sm font-semibold">
              {choisis.length > 1 ? `${choisis.length} jours choisis` : "1 jour choisi"} : {choisis.map((j) => libelleJour(j)).join(", ")}
            </p>
            <section className="space-y-2">
              {etape(2, demiJourneesPossibles ? "Journée entière ou demi-journée ?" : "À quelle heure ?")}
              {demiJourneesPossibles ? (
                <ul className="space-y-2">
                  {choisis.map((j) => (
                    <li key={j} className="flex flex-col gap-1.5 rounded-lg border p-2 sm:flex-row sm:items-center sm:gap-3">
                      <span className="min-w-0 flex-1 text-sm font-medium">{libelleJour(j)}</span>
                      <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={`Créneau du ${libelleJour(j)}`}>
                        {CRENEAUX.map((c) => {
                          const actif = creneauDe(j) === c.cle;
                          const possible = (libresDe.get(j) ?? ["journee"]).includes(c.cle);
                          const t = c.cle === "matin" ? creneaux.matin! : c.cle === "apres_midi" ? creneaux.apres_midi! : creneaux.journee;
                          return (
                            <button
                              key={c.cle}
                              type="button"
                              role="radio"
                              aria-checked={actif}
                              disabled={!possible}
                              onClick={() => setDemis((d) => ({ ...d, [j]: c.cle }))}
                              className={`flex min-h-11 flex-col items-center justify-center rounded-md border px-2 text-sm leading-tight transition-colors ${
                                actif ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-primary/5"
                              } disabled:cursor-not-allowed disabled:opacity-40`}
                            >
                              <span className="font-medium">{c.court}</span>
                              <span className="text-[0.6875rem] opacity-80">{possible ? plageCourte(t) : "pris"}</span>
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Toute la journée, {plageCourte(creneaux.journee)}.</p>
              )}
            </section>

            <section className="space-y-2">
              {etape(3, "Qui êtes-vous ?")}
              {identiteConnue && !modifierIdentite ? (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                  <span className="size-5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: couleur }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{identite.nom}</span>
                    {identite.contact && <span className="text-muted-foreground"> · {identite.contact}</span>}
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setModifierIdentite(true)}>
                    <Pencil className="size-4" />
                    Modifier
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="planning-nom">Votre nom ou votre société</Label>
                    <Input
                      id="planning-nom"
                      value={identite.nom}
                      onChange={(e) => setIdentite((i) => ({ ...i, nom: e.target.value }))}
                      maxLength={80}
                      required
                      autoComplete="name"
                      className="h-11 text-base"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="planning-contact">Votre téléphone ou e-mail</Label>
                    <Input
                      id="planning-contact"
                      value={identite.contact}
                      onChange={(e) => setIdentite((i) => ({ ...i, contact: e.target.value }))}
                      maxLength={120}
                      autoComplete="tel"
                      inputMode="email"
                      className="h-11 text-base"
                      placeholder="Pour vous répondre"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-sm font-medium">Votre couleur</span>
                    <p className="text-xs text-muted-foreground">Vos jours apparaîtront de cette couleur dans l&apos;agenda de {prestataireNom}.</p>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Votre couleur">
                      {COULEURS_DEMANDE.map((c) => {
                        const active = couleur === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={c.label}
                            title={c.label}
                            onClick={() => setIdentite((i) => ({ ...i, couleur: c.hex }))}
                            className={`flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-transform ${active ? "scale-110 ring-2 ring-foreground" : "ring-1 ring-black/10"}`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {active && <Check className="size-5 text-white" strokeWidth={3} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-3">
              {etape(4, chantiers.length > 1 ? "Les chantiers (facultatif)" : "Le chantier (facultatif)")}
              {chantiers.map((c, idx) => {
                const plusieurs = chantiers.length > 1;
                const joursDuChantier = choisis.filter((j) => chantierDe(j) === c.id);
                return (
                  <div key={c.id} className={plusieurs ? "space-y-3 rounded-lg border p-3" : "space-y-3"}>
                    {plusieurs && (
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">Chantier {idx + 1}</p>
                        {idx > 0 && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => retirerChantier(c.id)}>
                            <X className="size-4" />
                            Retirer
                          </Button>
                        )}
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor={`planning-chantier-${c.id}`}>Quels travaux ?</Label>
                        <Input
                          id={`planning-chantier-${c.id}`}
                          value={c.travaux}
                          onChange={(e) => modifierChantier(c.id, "travaux", e.target.value)}
                          maxLength={200}
                          className="h-11 text-base"
                          placeholder="Ex : pose d'un bi-split"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`planning-adresse-${c.id}`}>Adresse du chantier</Label>
                        <Input
                          id={`planning-adresse-${c.id}`}
                          value={c.adresse}
                          onChange={(e) => modifierChantier(c.id, "adresse", e.target.value)}
                          maxLength={200}
                          className="h-11 text-base"
                          autoComplete="street-address"
                          placeholder="Ex : 12 rue des Alpes, Meylan"
                        />
                      </div>
                    </div>
                    {plusieurs && (
                      <div className="space-y-1.5">
                        <p className="text-sm font-medium">Quels jours ?</p>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Jours du chantier ${idx + 1}`}>
                          <button
                            type="button"
                            onClick={() => setAffectation((a) => ({ ...a, ...Object.fromEntries(choisis.map((j) => [j, c.id])) }))}
                            className="min-h-9 rounded-full border px-3 text-xs font-medium hover:bg-primary/5"
                          >
                            Tous les jours
                          </button>
                          {choisis.map((j) => {
                            const ici = joursDuChantier.includes(j);
                            return (
                              <button
                                key={j}
                                type="button"
                                aria-pressed={ici}
                                onClick={() => setAffectation((a) => ({ ...a, [j]: c.id }))}
                                className={`flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${
                                  ici ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-primary/5"
                                }`}
                              >
                                {ici && <Check className="size-3" />}
                                {libelleJour(j)}
                              </button>
                            );
                          })}
                        </div>
                        {joursDuChantier.length === 0 && <p className="text-xs text-muted-foreground">Touchez les jours de ce chantier.</p>}
                      </div>
                    )}
                  </div>
                );
              })}
              {choisis.length > 1 && (
                <Button type="button" variant="outline" size="sm" onClick={ajouterChantier}>
                  <Plus className="size-4" />
                  Un autre chantier pour certains jours
                </Button>
              )}
              <div className="space-y-1">
                <Label htmlFor="planning-message">Une précision ?</Label>
                <Textarea id="planning-message" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} placeholder="Ex : code du portail 1234, appeler avant d'arriver." />
              </div>
            </section>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg" className="flex-1 text-base" disabled={envoi}>
                {envoi ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
                Envoyer ma demande
              </Button>
              <Button type="button" size="lg" variant="outline" onClick={() => setChoisis([])} disabled={envoi}>
                Annuler
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
