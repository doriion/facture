import { Eye } from "lucide-react";

import { AffichageReglages } from "@/components/affichage-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Paramètres → Affichage : taille du texte et contraste, par appareil. */
export function AffichageCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eye className="size-5" />
          Affichage
        </CardTitle>
        <CardDescription>Plus lisible sur le chantier : texte plus grand, contraste renforcé. Le mode clair ou sombre se choisit dans le menu du compte, en haut.</CardDescription>
      </CardHeader>
      <CardContent>
        <AffichageReglages />
      </CardContent>
    </Card>
  );
}
