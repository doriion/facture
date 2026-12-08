/**
 * Réglages d'affichage (taille du texte, contraste) — logique PURE,
 * testée. Mémorisés sur l'appareil, appliqués AVANT le premier rendu
 * par un script du <head> (comme le thème), puis modifiables en direct.
 *
 * Deux attributs sur <html> : data-taille (normal | grand | tres-grand)
 * fait varier la taille de base dont toutes les tailles de texte
 * dérivent ; data-contraste="fort" fonce les textes secondaires.
 */

export type TailleTexte = "normal" | "grand" | "tres-grand";
export type Contraste = "normal" | "fort";
export type PreferenceAffichage = { taille: TailleTexte; contraste: Contraste };

export const CLE_AFFICHAGE = "facture-ae:affichage";
export const TAILLES: TailleTexte[] = ["normal", "grand", "tres-grand"];
export const AFFICHAGE_DEFAUT: PreferenceAffichage = { taille: "normal", contraste: "normal" };

export const LABELS_TAILLE: Record<TailleTexte, string> = {
  normal: "Normal",
  grand: "Grand",
  "tres-grand": "Très grand",
};

/** Taille de base (px) par réglage : tout le reste suit (rem). */
export const PX_PAR_TAILLE: Record<TailleTexte, number> = { normal: 16, grand: 18, "tres-grand": 20 };

/** Lecture défensive d'une valeur stockée (JSON ou rien). */
export function affichageValide(valeur: unknown): PreferenceAffichage {
  let o: unknown = valeur;
  if (typeof valeur === "string") {
    try {
      o = JSON.parse(valeur);
    } catch {
      return { ...AFFICHAGE_DEFAUT };
    }
  }
  if (!o || typeof o !== "object") return { ...AFFICHAGE_DEFAUT };
  const t = (o as { taille?: unknown }).taille;
  const c = (o as { contraste?: unknown }).contraste;
  return {
    taille: TAILLES.includes(t as TailleTexte) ? (t as TailleTexte) : "normal",
    contraste: c === "fort" ? "fort" : "normal",
  };
}

/** Attributs à poser sur <html> pour une préférence. */
export function attributsAffichage(pref: PreferenceAffichage): { "data-taille": TailleTexte | null; "data-contraste": "fort" | null } {
  return {
    "data-taille": pref.taille === "normal" ? null : pref.taille,
    "data-contraste": pref.contraste === "fort" ? "fort" : null,
  };
}

/**
 * Script du <head>, exécuté avant le premier affichage : sans lui, la
 * page s'afficherait en petit puis sauterait en grand une fois React
 * monté. Autonome et silencieux si le stockage est inaccessible.
 */
export function scriptAppliquerAffichage(): string {
  return `(function(){try{
var v=localStorage.getItem(${JSON.stringify(CLE_AFFICHAGE)});if(!v)return;
var p=JSON.parse(v);var h=document.documentElement;
if(p&&(p.taille==="grand"||p.taille==="tres-grand"))h.setAttribute("data-taille",p.taille);
if(p&&p.contraste==="fort")h.setAttribute("data-contraste","fort");
}catch(e){}})();`;
}
