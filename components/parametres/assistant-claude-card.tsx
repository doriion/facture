"use client";

import { useState } from "react";
import { Bot, Check, Copy, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const EXEMPLES = [
  "« Qu'est-ce que j'ai aujourd'hui ? »",
  "« Envoie les devis 40 et 41 à Dupont dans le même mail »",
  "« Fais un devis pour Martin : remplacement chauffe-eau 200 L, 890 € »",
  "« Facture le devis 38 et envoie-la »",
  "« Note : rappeler Mme Durand jeudi »",
  "« Mets un dépannage chez Bernard demain 14 h »",
];

/**
 * Connecteur Claude : l'URL secrète à coller dans Claude (claude.ai ou
 * l'application) pour que l'assistant lise et agisse dans l'application
 * au nom de l'artisan, en langage naturel.
 */
export function AssistantClaudeCard({ url, urlPublique }: { url: string | null; urlPublique: string }) {
  const [copie, setCopie] = useState<"publique" | "secrete" | null>(null);
  const [visible, setVisible] = useState(false);

  async function copier(quoi: "publique" | "secrete") {
    const valeur = quoi === "publique" ? urlPublique : url;
    if (!valeur) return;
    try {
      await navigator.clipboard.writeText(valeur);
      setCopie(quoi);
      toast.success("Adresse copiée", { description: "Collez-la dans Claude → Paramètres → Connecteurs." });
      setTimeout(() => setCopie(null), 2500);
    } catch {
      toast.error("Copie impossible", { description: "Sélectionnez l'adresse et copiez-la à la main." });
    }
  }

  const masquee = url ? url.replace(/\/api\/mcp\/.+$/, "/api/mcp/••••••••••••") : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="size-5" />
          Assistant Claude
        </CardTitle>
        <CardDescription>
          Pilotez l&apos;application en parlant à Claude : il consulte votre agenda, crée des devis et des factures, les envoie par e-mail, note vos tâches. Il agit en votre nom, avec vos données, rien de plus.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {url ? (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium">1. Copiez l&apos;adresse du connecteur</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-xs">{urlPublique}</code>
                <Button type="button" variant="outline" size="icon" onClick={() => copier("publique")} aria-label="Copier l'adresse">
                  {copie === "publique" ? <Check className="size-4 text-green-600" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-medium">2. Ajoutez-la dans Claude, puis autorisez</p>
              <p className="text-muted-foreground">
                Sur claude.ai ou dans l&apos;application Claude : Paramètres → Connecteurs → « Ajouter un connecteur personnalisé » → nom « NG Gestion », collez l&apos;adresse, enregistrez, puis « Connecter ». Claude vous ouvre NG Gestion : connectez-vous si besoin et appuyez sur « Autoriser ». Activez ensuite le connecteur dans une conversation (icône des outils).
              </p>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-medium">3. Parlez-lui normalement</p>
              <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                {EXEMPLES.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
            <details className="rounded-md border p-3 text-sm">
              <summary className="cursor-pointer font-medium">Autre méthode : adresse secrète (sans connexion)</summary>
              <div className="mt-2 space-y-2">
                <p className="text-muted-foreground">Pour un outil qui ne sait pas se connecter (scripts, Claude Code). Cette adresse est votre clé : ne la partagez pas.</p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-xs">{visible ? url : masquee}</code>
                  <Button type="button" variant="outline" size="icon" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer" : "Afficher"}>
                    {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                  <Button type="button" variant="outline" size="icon" onClick={() => copier("secrete")} aria-label="Copier l'adresse secrète">
                    {copie === "secrete" ? <Check className="size-4 text-green-600" /> : <Copy className="size-4" />}
                  </Button>
                </div>
              </div>
            </details>
            <p className="text-xs text-muted-foreground">
              Retirer l&apos;accès : dans Claude, Paramètres → Connecteurs → NG Gestion → déconnecter. Pour tout révoquer d&apos;un coup : définissez une nouvelle valeur à la variable MCP_TOKEN dans Vercel.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Non configuré : ajoutez la variable SUPABASE_SERVICE_ROLE_KEY (ou MCP_TOKEN) dans Vercel pour activer le connecteur.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
