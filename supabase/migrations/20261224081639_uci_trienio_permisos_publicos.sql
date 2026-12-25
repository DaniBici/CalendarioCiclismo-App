-- Las tablas del trienio heredaron TRUNCATE, REFERENCES y TRIGGER de los
-- permisos por defecto. Los roles públicos solo leen el ránking publicado.
revoke all on table public.uci_team_triennial_official, public.uci_team_triennial_rankings from anon, authenticated;
grant select on table public.uci_team_triennial_rankings to anon, authenticated;
