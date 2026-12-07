/**
 * Contexte d'une requête du connecteur Claude (MCP) : la session
 * Supabase du propriétaire, portée par AsyncLocalStorage pendant tout
 * le traitement. `createClient()` (lib/supabase/server.ts) la détecte
 * et construit un client authentifié SANS cookies : les actions serveur
 * existantes tournent alors telles quelles, sous la RLS habituelle,
 * comme si l'artisan avait cliqué lui-même.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import type { Session } from "@supabase/supabase-js";

const stockage = new AsyncLocalStorage<{ session: Session }>();

export function avecSessionMcp<T>(session: Session, fn: () => Promise<T>): Promise<T> {
  return stockage.run({ session }, fn);
}

export function sessionMcpCourante(): Session | null {
  return stockage.getStore()?.session ?? null;
}
