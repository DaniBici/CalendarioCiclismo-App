-- Índice de la clave foránea uci_ranking_penalties.stageRef → race_uci_stages.
-- Es la única clave foránea sin índice que señala el advisor (2026-12-09).
-- raceId ya tiene uci_ranking_penalties_race_idx.
-- CREATE INDEX normal, no CONCURRENTLY: apply-migration envuelve el archivo
-- en una transacción y la tabla es pequeña.
--
-- Idempotente. La marcha atrás está en index_uci_ranking_penalties_stage_ref.down.sql.

create index if not exists uci_ranking_penalties_stage_ref_idx
  on public.uci_ranking_penalties ("stageRef");

do $$
begin
  if not exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and indexname = 'uci_ranking_penalties_stage_ref_idx'
  ) then
    raise exception 'no se ha creado uci_ranking_penalties_stage_ref_idx';
  end if;
end $$;
