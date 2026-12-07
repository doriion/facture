import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import type { Database } from "@/types/database";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { memoriserGetUser } from "@/lib/supabase/memo-get-user";
import { sessionMcpCourante } from "@/lib/mcp/contexte";

/**
 * Client Supabase côté serveur (RSC, route handlers, server actions).
 * Le contournement try/catch sur `set` est nécessaire car en pur RSC
 * les cookies sont en lecture seule.
 *
 * Mémoïsé par requête (React `cache`) : une page qui appelle cinq
 * actions n'instancie plus cinq clients. Surtout, `auth.getUser()` —
 * un aller-retour réseau vers Supabase Auth à CHAQUE appel, soit un
 * par action — n'est effectué qu'une fois par requête : la réponse
 * réussie est partagée entre toutes les actions de la même requête.
 * Une réponse sans utilisateur (session expirée, échec) n'est jamais
 * mémorisée, et une connexion/déconnexion n'appelle pas getUser après
 * coup dans la même requête (elles redirigent).
 */
export const createClient = cache(async () => {
  // Requête du connecteur Claude (lib/mcp) : pas de cookies, la session
  // du propriétaire est portée par le contexte. Client en mémoire,
  // mêmes droits (RLS) que l'artisan connecté, rien n'est écrit dans la
  // réponse.
  const sessionMcp = sessionMcpCourante();
  if (sessionMcp) {
    const clientMcp = createSupabaseClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${sessionMcp.access_token}` } },
    });
    await clientMcp.auth.setSession({ access_token: sessionMcp.access_token, refresh_token: sessionMcp.refresh_token });
    clientMcp.auth.getUser = memoriserGetUser(clientMcp.auth.getUser.bind(clientMcp.auth));
    return clientMcp;
  }

  // Next 15+ : cookies() est asynchrone ; createClient l'est donc
  // aussi (`await createClient()`), prêt pour Next 16.
  const cookieStore = await cookies();

  const client = createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Appel depuis un Server Component pur : ignorer.
        }
      },
    },
  });

  client.auth.getUser = memoriserGetUser(client.auth.getUser.bind(client.auth));

  return client;
});
