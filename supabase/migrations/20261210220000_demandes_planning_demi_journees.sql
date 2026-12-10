-- Planning partagé : une demi-journée (matin ou après-midi) peut être
-- demandée sur un jour dont l'autre moitié est prise ou déjà demandée.
-- L'unicité « une demande en attente par jour » devient « par jour et
-- heure de début » ; le serveur revérifie le chevauchement. Additive :
-- un index remplacé. Rollback : recréer l'index sur (user_id, date_jour).
drop index if exists public.demandes_planning_jour_en_attente;
create unique index if not exists demandes_planning_creneau_en_attente
  on public.demandes_planning (user_id, date_jour, heure_debut)
  where statut = 'en_attente';
