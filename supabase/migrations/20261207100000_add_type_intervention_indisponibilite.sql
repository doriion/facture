-- Type d'intervention « indisponibilite » : vacances, journée perso,
-- formation… posées dans l'agenda sans être des interventions
-- facturables (elles ne comptent ni dans « à facturer » ni dans les
-- chiffres). Additif : la contrainte accepte une valeur de plus, rien
-- d'autre ne change. RLS inchangée.
alter table public.interventions drop constraint if exists interventions_type_check;
alter table public.interventions
  add constraint interventions_type_check
  check (type = any (array['installation'::text, 'depannage'::text, 'entretien'::text, 'autre'::text, 'indisponibilite'::text]));
