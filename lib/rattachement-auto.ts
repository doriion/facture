/**
 * Rattachement automatique d'un rendez-vous à une fiche — logique PURE,
 * testée dans rattachement-auto.test.ts.
 *
 * Un rendez-vous saisi vite (« Creux Nicolas installation mono split »,
 * « Mougin Benoît (NAT + AURELIEN) 279 rue Calmette ») n'a souvent pas
 * de client coché alors que la fiche existe. On ne rattache que quand
 * c'est SÛR : le téléphone du texte est celui d'une seule fiche, ou tous
 * les mots du nom d'une seule fiche figurent dans le texte. Au moindre
 * doute (deux fiches possibles, nom d'un seul mot trop court), rien.
 *
 * Même principe pour le donneur d'ordre : chaque société peut avoir un
 * repère dans ses plannings (« (NAT + », « AEC ») ; un rendez-vous qui
 * le contient est pour elle.
 */

import { extraireTelephone, telephoneNormalise } from "@/lib/agenda-contact";
import { normaliser } from "@/lib/catalogue-recherche";

export type ClientRattachable = {
  id: string;
  nom: string;
  raison_sociale?: string | null;
  telephone?: string | null;
};

export type Correspondance = { id: string; nom: string; par: "telephone" | "nom" };

const CIVILITES = new Set(["m", "mr", "mme", "mlle", "monsieur", "madame", "mademoiselle", "sci", "sas", "sarl", "eurl", "ets"]);

/** Mots significatifs d'un nom de fiche : sans civilité, trois lettres au moins. */
export function motsDuNom(nom: string): string[] {
  return normaliser(nom)
    .split(" ")
    .filter((m) => m.length >= 3 && !CIVILITES.has(m));
}

function contientTousLesMots(texteNormalise: string, mots: string[]): boolean {
  const presents = new Set(texteNormalise.split(" "));
  return mots.length > 0 && mots.every((m) => presents.has(m));
}

/**
 * La fiche que le texte désigne sans ambiguïté, ou null.
 * Téléphone d'abord (le plus sûr), puis nom complet ; un nom d'un seul
 * mot doit faire cinq lettres au moins (« Igor » ne suffit pas, « Infanti » oui).
 */
export function clientCorrespondant(texte: string | null | undefined, clients: ClientRattachable[]): Correspondance | null {
  const t = (texte ?? "").trim();
  if (!t || clients.length === 0) return null;

  const tel = extraireTelephone(t);
  if (tel) {
    const cible = telephoneNormalise(tel);
    const parTel = clients.filter((c) => c.telephone && telephoneNormalise(c.telephone) === cible);
    if (parTel.length === 1) return { id: parTel[0]!.id, nom: parTel[0]!.nom, par: "telephone" };
  }

  const tn = normaliser(t);
  const parNom = clients.filter((c) => {
    for (const libelle of [c.nom, c.raison_sociale]) {
      if (!libelle) continue;
      const mots = motsDuNom(libelle);
      if (mots.length === 0) continue;
      if (mots.length === 1 && mots[0]!.length < 5) continue;
      if (contientTousLesMots(tn, mots)) return true;
    }
    return false;
  });
  if (parNom.length === 1) {
    // « Dupont » trouvé alors qu'une fiche « Dupont Marie » existe aussi :
    // le texte peut parler de l'une ou de l'autre, on ne tranche pas.
    const mots = motsDuNom(parNom[0]!.nom);
    const homonymePlusPrecis = clients.some(
      (c) => c.id !== parNom[0]!.id && motsDuNom(c.nom).length > mots.length && mots.every((m) => motsDuNom(c.nom).includes(m)),
    );
    if (homonymePlusPrecis) return null;
    return { id: parNom[0]!.id, nom: parNom[0]!.nom, par: "nom" };
  }
  if (parNom.length > 1) {
    // Deux fiches dont l'une est plus précise (« Dupont » et « Dupont Marie ») :
    // la plus longue l'emporte seulement si elle est la seule de cette longueur.
    const scores = parNom.map((c) => ({ c, n: motsDuNom(c.nom).length }));
    const max = Math.max(...scores.map((s) => s.n));
    const meilleurs = scores.filter((s) => s.n === max);
    if (meilleurs.length === 1 && max >= 2) return { id: meilleurs[0]!.c.id, nom: meilleurs[0]!.c.nom, par: "nom" };
  }
  return null;
}

export type DonneurAvecRepere = { id: string; nom: string; marqueur_planning?: string | null };

function compact(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Le donneur d'ordre dont le repère figure dans le texte, tel quel
 * (« (NAT + » reste « (nat + » : la ponctuation du repère compte, elle
 * distingue « NAT + AURELIEN » d'un simple « Nat »). Insensible à la
 * casse et aux espaces multiples. Deux repères trouvés = doute = null.
 */
export function donneurCorrespondant(texte: string | null | undefined, donneurs: DonneurAvecRepere[]): DonneurAvecRepere | null {
  const t = compact(texte ?? "");
  if (!t) return null;
  const trouves = donneurs.filter((d) => {
    const rep = compact(d.marqueur_planning ?? "");
    return rep.length >= 2 && t.includes(rep);
  });
  return trouves.length === 1 ? trouves[0]! : null;
}
