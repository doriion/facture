-- =============================================================================
-- Planning partagé : un lien public (jeton) montre les jours libres et
-- occupés de l'artisan, sans nom de client ni adresse. Un collaborateur
-- ou un donneur d'ordre y choisit des jours libres et indique ses
-- horaires ; la demande attend dans l'agenda, où l'artisan l'accepte
-- (elle devient un rendez-vous) ou la refuse.
--
-- Migration STRICTEMENT ADDITIVE : une colonne nullable, une table.
-- RLS owner-only ; la page publique passe par le service role côté
-- serveur, jamais par anon. Rollback :
--   drop table public.demandes_planning;
--   alter table public.profil_entreprise drop column planning_token;
-- =============================================================================

alter table public.profil_entreprise
  add column if not exists planning_token text unique;

comment on column public.profil_entreprise.planning_token is
  'Jeton opaque du lien public de planning partagé (null = lien désactivé).';

create table if not exists public.demandes_planning (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Un envoi du formulaire = un lot (plusieurs jours, mêmes horaires).
  lot_id uuid not null,
  date_jour date not null,
  heure_debut time not null,
  heure_fin time not null,
  demandeur_nom text not null check (char_length(demandeur_nom) between 1 and 80),
  demandeur_contact text check (demandeur_contact is null or char_length(demandeur_contact) <= 120),
  message text check (message is null or char_length(message) <= 500),
  statut text not null default 'en_attente'
    check (statut in ('en_attente', 'acceptee', 'refusee')),
  intervention_id uuid references public.interventions(id) on delete set null,
  created_at timestamptz not null default now(),
  traitee_le timestamptz,
  check (heure_debut < heure_fin)
);

create index if not exists idx_demandes_planning_user_statut
  on public.demandes_planning (user_id, statut, date_jour);
create index if not exists idx_demandes_planning_intervention
  on public.demandes_planning (intervention_id)
  where intervention_id is not null;
-- Une seule demande en attente par jour : deux personnes ne réservent
-- pas le même jour en même temps.
create unique index if not exists demandes_planning_jour_en_attente
  on public.demandes_planning (user_id, date_jour)
  where statut = 'en_attente';

alter table public.demandes_planning enable row level security;

create policy "demandes_planning_owner_select"
  on public.demandes_planning for select using ((select auth.uid()) = user_id);
create policy "demandes_planning_owner_update"
  on public.demandes_planning for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "demandes_planning_owner_delete"
  on public.demandes_planning for delete using ((select auth.uid()) = user_id);

comment on table public.demandes_planning is
  'Jours demandés depuis le lien public de planning partagé ; acceptée = rendez-vous créé dans l''agenda.';
