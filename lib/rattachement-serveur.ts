import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { clientCorrespondant, donneurCorrespondant } from "@/lib/rattachement-auto";

type Client = Pick<SupabaseClient<Database>, "from">;

/**
 * Client et donneur d'ordre déduits du texte d'un rendez-vous quand ils
 * ne sont pas renseignés : fiche désignée sans ambiguïté (nom complet
 * ou téléphone), société dont le repère de planning figure dans le
 * texte. Une fiche reconnue qui est elle-même donneuse d'ordre (la
 * société a demandé le jour depuis le lien de planning) devient le
 * donneur, pas le client. Rien n'est deviné au doute
 * (lib/rattachement-auto).
 */
export async function completerRattachement<T extends { client_id?: string | null; donneur_ordre_id?: string | null; description?: string | null }>(
  supabase: Client,
  v: T,
): Promise<T> {
  if ((v.client_id && v.donneur_ordre_id) || !v.description?.trim()) return v;
  const { data } = await supabase.from("clients").select("id, nom, raison_sociale, telephone, est_donneur_ordre, marqueur_planning");
  const fiches = data ?? [];
  let client_id = v.client_id;
  let donneur_ordre_id = v.donneur_ordre_id;
  if (!client_id) {
    const c = clientCorrespondant(v.description, fiches);
    if (c) {
      const fiche = fiches.find((f) => f.id === c.id);
      if (fiche?.est_donneur_ordre) donneur_ordre_id = donneur_ordre_id || c.id;
      else client_id = c.id;
    }
  }
  if (!donneur_ordre_id) {
    donneur_ordre_id = donneurCorrespondant(v.description, fiches.filter((c) => c.est_donneur_ordre))?.id || donneur_ordre_id;
  }
  return { ...v, client_id, donneur_ordre_id };
}
