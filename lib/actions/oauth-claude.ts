"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { secretOauth } from "@/lib/mcp/config";
import { DUREE_CODE_S, lireDemandeAutorisation, signer, urlRetour } from "@/lib/mcp/oauth";

/**
 * L'artisan, connecté, autorise (ou refuse) Claude : un code signé,
 * valable cinq minutes et lié au défi PKCE, repart vers Claude.
 */
export async function repondreAutorisationClaudeAction(formData: FormData): Promise<void> {
  const q: Record<string, string | undefined> = {};
  for (const cle of ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "response_type"]) {
    const v = formData.get(cle);
    if (typeof v === "string" && v) q[cle] = v;
  }
  const secret = secretOauth();
  if (!secret) redirect("/oauth/authorize?erreur=non-configure");
  const lecture = lireDemandeAutorisation(q, secret);
  if (!lecture.ok) redirect(`/oauth/authorize?erreur=${encodeURIComponent(lecture.erreur)}`);
  const { demande } = lecture;

  if (formData.get("decision") !== "autoriser") {
    redirect(urlRetour(demande.redirect_uri, { error: "access_denied", error_description: "Accès refusé par l'utilisateur.", state: demande.state }));
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/oauth/authorize")}`);

  const maintenant = Math.floor(Date.now() / 1000);
  const code = signer(
    { kind: "code", client_id: demande.client_id, redirect_uri: demande.redirect_uri, code_challenge: demande.code_challenge, sub: user.id, exp: maintenant + DUREE_CODE_S, iat: maintenant },
    secret,
  );
  redirect(urlRetour(demande.redirect_uri, { code, state: demande.state }));
}
