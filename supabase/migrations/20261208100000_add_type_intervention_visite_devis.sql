-- Type d'intervention « visite_devis » : passage chez un prospect pour
-- chiffrer (jamais à facturer ; la suite, c'est un devis). Additif : la
-- contrainte accepte une valeur de plus, rien d'autre ne change. RLS
-- inchangée.
alter table public.interventions drop constraint if exists interventions_type_check;
alter table public.interventions
  add constraint interventions_type_check
  check (type = any (array['installation'::text, 'depannage'::text, 'entretien'::text, 'autre'::text, 'indisponibilite'::text, 'visite_devis'::text]));
