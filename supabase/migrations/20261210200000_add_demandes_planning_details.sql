-- Planning partagé : la personne qui demande des jours choisit sa
-- couleur (celle du rendez-vous dans l'agenda) et décrit le chantier et
-- son adresse. Trois colonnes nullables, additives. RLS inchangée.
alter table public.demandes_planning
  add column if not exists couleur text check (couleur is null or couleur ~ '^#[0-9a-f]{6}$'),
  add column if not exists chantier text check (chantier is null or char_length(chantier) <= 200),
  add column if not exists adresse text check (adresse is null or char_length(adresse) <= 200);
