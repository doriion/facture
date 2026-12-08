-- Repère d'un donneur d'ordre dans ses plannings (« (NAT + », « AEC ») :
-- un rendez-vous dont le texte le contient lui est rattaché
-- automatiquement. Colonne nullable, additive. RLS inchangée.
alter table public.clients
  add column if not exists marqueur_planning text
  check (marqueur_planning is null or char_length(marqueur_planning) <= 60);
