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
export function AssistantClaudeCard({ url }: { url: string | null }) {
  const [copie, setCopie] = useState(false);
  const [visible, setVisible] = useState(false);

  async function copier() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopie(true);
      toast.success("Adresse copiée", { description: "Collez-la dans Claude → Paramètres → Connecteurs." });
      setTimeout(() => setCopie(false), 2500);
    } catch {
      toast.error("Copie impossible", { description: "Affichez l'adresse et copiez-la à la main." });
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
              <p className="text-sm font-medium">1. Copiez cette adresse (elle est votre clé : ne la partagez pas)</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-xs">{visible ? url : masquee}</code>
                <Button type="button" variant="outline" size="icon" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer" : "Afficher"}>
                  {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
                <Button type="button" variant="outline" size="icon" onClick={copier} aria-label="Copier l'adresse">
                  {copie ? <Check className="size-4 text-green-600" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-medium">2. Ajoutez-la dans Claude</p>
              <p className="text-muted-foreground">
                Sur claude.ai ou dans l&apos;application Claude : Paramètres → Connecteurs → « Ajouter un connecteur personnalisé » → nom « NG Gestion », collez l&apos;adresse, enregistrez. Puis activez-le dans une conversation (icône des outils).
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
            <p className="text-xs text-muted-foreground">
              Pour révoquer l&apos;accès : définissez une nouvelle valeur à la variable MCP_TOKEN dans Vercel (ou régénérez la clé service Supabase), l&apos;ancienne adresse cesse de fonctionner.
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
