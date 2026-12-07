-- Donneur d'ordre : la société pour laquelle une intervention est faite
-- et qui la paie (ex. Air Eco Clim pour les tournées d'entretien). Ces
-- interventions ne sont pas facturées une par une au particulier : elles
-- partent au mois sur un RELEVÉ, une facture au donneur d'ordre avec une
-- ligne par intervention (interventions.facture_id pointe alors vers
-- cette facture, colonne existante).
--
-- Migration ADDITIVE : deux colonnes nullable / à défaut, un index.
-- RLS inchangée : mêmes tables, mêmes politiques auth.uid() = user_id.

alter table public.interventions
  add column if not exists donneur_ordre_id uuid references public.clients(id) on delete set null;

create index if not exists interventions_donneur_ordre_idx
  on public.interventions (donneur_ordre_id)
  where donneur_ordre_id is not null;

comment on column public.interventions.donneur_ordre_id is
  'Client (société) pour qui l''intervention est faite et qui la paie au mois (relevé). Null = facturée directement.';

alter table public.clients
  add column if not exists est_donneur_ordre boolean not null default false;

comment on column public.clients.est_donneur_ordre is
  'Société donneuse d''ordre (tournées d''entretien) : proposée dans les sélecteurs, facturée par relevé mensuel.';
