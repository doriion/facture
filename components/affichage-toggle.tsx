"use client";

import { useEffect, useState } from "react";
import { Check, Contrast, Type } from "lucide-react";

import { AFFICHAGE_DEFAUT, affichageValide, attributsAffichage, CLE_AFFICHAGE, LABELS_TAILLE, TAILLES, type PreferenceAffichage, type TailleTexte } from "@/lib/affichage";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function lire(): PreferenceAffichage {
  try {
    return affichageValide(localStorage.getItem(CLE_AFFICHAGE));
  } catch {
    return { ...AFFICHAGE_DEFAUT };
  }
}

/** Pose les attributs sur <html> et mémorise ; silencieux si le stockage refuse. */
export function appliquerAffichage(pref: PreferenceAffichage) {
  const attrs = attributsAffichage(pref);
  const h = document.documentElement;
  for (const [nom, valeur] of Object.entries(attrs)) {
    if (valeur) h.setAttribute(nom, valeur);
    else h.removeAttribute(nom);
  }
  try {
    localStorage.setItem(CLE_AFFICHAGE, JSON.stringify(pref));
  } catch {
    // Navigation privée : vaut pour cette session.
  }
}

function useAffichage() {
  const [pref, setPref] = useState<PreferenceAffichage>(AFFICHAGE_DEFAUT);
  const [monte, setMonte] = useState(false);
  useEffect(() => {
    setPref(lire());
    setMonte(true);
  }, []);
  function changer(patch: Partial<PreferenceAffichage>) {
    const suivante = { ...pref, ...patch };
    setPref(suivante);
    appliquerAffichage(suivante);
  }
  return { pref, monte, changer };
}

/** Entrées du menu du compte : taille du texte et contraste. */
export function AffichageToggle() {
  const { pref, monte, changer } = useAffichage();
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Taille du texte</DropdownMenuLabel>
      {TAILLES.map((t) => (
        <DropdownMenuItem
          key={t}
          className="cursor-pointer"
          onSelect={(e) => {
            e.preventDefault();
            changer({ taille: t });
          }}
        >
          <Type className="size-4" />
          <span>{LABELS_TAILLE[t]}</span>
          {monte && pref.taille === t && <Check className="ml-auto size-4 text-primary" />}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem
        className="cursor-pointer"
        onSelect={(e) => {
          e.preventDefault();
          changer({ contraste: pref.contraste === "fort" ? "normal" : "fort" });
        }}
      >
        <Contrast className="size-4" />
        <span>Contraste renforcé</span>
        {monte && pref.contraste === "fort" && <Check className="ml-auto size-4 text-primary" />}
      </DropdownMenuItem>
    </>
  );
}

/** Carte des réglages : mêmes choix, en gros boutons avec aperçu immédiat. */
export function AffichageReglages() {
  const { pref, monte, changer } = useAffichage();
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Taille du texte</p>
        <div className="grid grid-cols-3 gap-2">
          {TAILLES.map((t: TailleTexte) => (
            <Button key={t} type="button" variant={monte && pref.taille === t ? "default" : "outline"} className={cn("h-auto flex-col gap-0.5 py-3", t === "grand" && "text-[1.0625em]", t === "tres-grand" && "text-[1.125em]")} onClick={() => changer({ taille: t })}>
              <span className="text-lg font-bold">Aa</span>
              <span className="text-xs">{LABELS_TAILLE[t]}</span>
            </Button>
          ))}
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={monte && pref.contraste === "fort"} onChange={(e) => changer({ contraste: e.target.checked ? "fort" : "normal" })} />
        <span>
          Contraste renforcé
          <span className="block text-xs text-muted-foreground">Textes secondaires plus foncés, bordures plus marquées : utile en plein soleil.</span>
        </span>
      </label>
      <p className="text-xs text-muted-foreground">Ces réglages sont propres à cet appareil et s&apos;appliquent tout de suite, partout dans l&apos;application.</p>
    </div>
  );
}
