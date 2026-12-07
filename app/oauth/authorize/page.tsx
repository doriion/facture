import { Bot, ShieldCheck } from "lucide-react";

import { repondreAutorisationClaudeAction } from "@/lib/actions/oauth-claude";
import { secretOauth } from "@/lib/mcp/config";
import { lireDemandeAutorisation } from "@/lib/mcp/oauth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Autoriser Claude — NG Gestion" };
export const dynamic = "force-dynamic";

const CHAMPS = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "response_type"] as const;

/**
 * Écran de consentement OAuth : Claude y envoie l'artisan (déjà
 * connecté, le middleware s'en assure) pour autoriser le connecteur.
 */
export default async function AutoriserClaudePage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const brut = await props.searchParams;
  const q: Record<string, string | undefined> = {};
  for (const c of CHAMPS) {
    const v = brut[c];
    q[c] = Array.isArray(v) ? v[0] : v;
  }
  const erreurUrl = typeof brut.erreur === "string" ? brut.erreur : null;
  const secret = secretOauth();
  const lecture = secret ? lireDemandeAutorisation(q, secret) : ({ ok: false, erreur: "Connecteur non configuré." } as const);
  const message = erreurUrl ?? (lecture.ok ? null : lecture.erreur);

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-5" />
            Claude demande l&apos;accès à NG Gestion
          </CardTitle>
          <CardDescription>
            {lecture.ok ? `« ${lecture.demande.client.name} » pourra lire et agir dans votre application en votre nom : agenda, clients, devis, factures, tâches.` : "La demande n'a pas pu être vérifiée."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{message}</p>}
          {lecture.ok && (
            <>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-600" />
                  Mêmes droits que vous, rien de plus ; vous pouvez retirer l&apos;accès à tout moment depuis Claude (Connecteurs).
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-600" />
                  Claude vous demande confirmation avant d&apos;envoyer un e-mail ou de créer un document.
                </li>
              </ul>
              <form action={repondreAutorisationClaudeAction} className="flex flex-col gap-2 sm:flex-row-reverse">
                {CHAMPS.map((c) => (q[c] ? <input key={c} type="hidden" name={c} value={q[c]} /> : null))}
                <Button type="submit" name="decision" value="autoriser" size="lg" className="flex-1">
                  Autoriser
                </Button>
                <Button type="submit" name="decision" value="refuser" variant="outline" size="lg" className="flex-1">
                  Refuser
                </Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
