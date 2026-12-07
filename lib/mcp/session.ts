import "server-only";

import { createClient as createSupabaseClient, type Session } from "@supabase/supabase-js";

import { createServiceClient } from "@/lib/supabase/service";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import type { Database } from "@/types/database";

/**
 * Session Supabase du PROPRIÉTAIRE de l'application, pour que le
 * connecteur Claude agisse en son nom : un lien magique est généré par
 * l'API admin (jamais envoyé), puis échangé contre une vraie session
 * utilisateur. Les requêtes passent ensuite sous la RLS normale, pas
 * avec la clé service. La session est gardée en mémoire tant qu'elle
 * est valable (une heure environ).
 */
let cache: { session: Session; expire: number } | null = null;
const MARGE_MS = 5 * 60_000;

export async function sessionProprietaire(): Promise<Session> {
  if (cache && cache.expire - Date.now() > MARGE_MS) return cache.session;

  const admin = createServiceClient();
  const email = (process.env.MCP_PROPRIETAIRE_EMAIL ?? "").trim() || (await emailDuSeulCompte(admin));

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) throw new Error(`Session du propriétaire impossible : ${error?.message ?? "lien non généré"}.`);

  const anon = createSupabaseClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: verif, error: erreurVerif } = await anon.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (erreurVerif || !verif.session) throw new Error(`Session du propriétaire refusée : ${erreurVerif?.message ?? "pas de session"}.`);

  cache = { session: verif.session, expire: (verif.session.expires_at ?? 0) * 1000 };
  return verif.session;
}

async function emailDuSeulCompte(admin: ReturnType<typeof createServiceClient>): Promise<string> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 2 });
  if (error) throw new Error(`Comptes illisibles : ${error.message}`);
  const utilisateurs = data.users.filter((u) => u.email);
  if (utilisateurs.length !== 1) {
    throw new Error("Plusieurs comptes : définissez MCP_PROPRIETAIRE_EMAIL (Vercel) pour désigner celui du connecteur.");
  }
  return utilisateurs[0]!.email!;
}
