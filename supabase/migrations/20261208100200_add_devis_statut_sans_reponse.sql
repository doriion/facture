-- Statut de devis « sans_reponse » : devis envoyé resté sans suite
-- bien après sa validité, classé automatiquement pour ne plus peser
-- comme un devis en cours. Additif : une valeur de plus dans la
-- contrainte, aucun devis existant modifié par la migration. RLS
-- inchangée.
alter table public.devis drop constraint if exists devis_statut_check;
alter table public.devis
  add constraint devis_statut_check
  check (statut = any (array['brouillon'::text, 'envoye'::text, 'accepte'::text, 'refuse'::text, 'expire'::text, 'sans_reponse'::text]));
