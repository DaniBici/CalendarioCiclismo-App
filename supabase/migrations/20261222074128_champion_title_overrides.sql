-- Títulos de campeón vigentes anteriores al historial de carreras en `races`
-- (p. ej. Campeonatos Nacionales de México 2025, celebrados en octubre de 2025,
-- cuyo tope automático de 13 meses vencería antes de la edición de enero de 2027).
-- `champion_titles()` acota cada fila automáticamente a la víspera de la
-- siguiente edición registrada en `races` (`next_d - 1`) o a `"validUntil"`, lo
-- que ocurra antes, de modo que al publicarse los resultados de la edición
-- siguiente el nuevo campeón toma el relevo sin intervención manual.

create table if not exists public.champion_title_overrides (
  id text primary key,
  scope text not null check (scope in ('national', 'continental', 'world')),
  area text not null,
  discipline text not null check (discipline in ('road', 'itt')),
  category text not null default 'elite' check (category in ('elite', 'u23')),
  gender text not null check (gender in ('male', 'female')),
  "championshipDate" date not null,
  "validUntil" date not null,
  "globalRiderId" text not null,
  notes text,
  "createdAt" timestamptz not null default now(),
  check ("validUntil" >= "championshipDate")
);

comment on table public.champion_title_overrides is
  'Títulos de campeón vigentes que no pueden derivarse aún de races/race_uci_results (por ejemplo, ediciones previas a 2026 o con más de 13 meses hasta la edición siguiente).';

alter table public.champion_title_overrides enable row level security;

drop policy if exists "Lectura pública de champion_title_overrides" on public.champion_title_overrides;
create policy "Lectura pública de champion_title_overrides"
  on public.champion_title_overrides
  for select
  to anon, authenticated
  using (true);

grant select on public.champion_title_overrides to anon, authenticated, cc_publicador;
grant select, insert, update, delete on public.champion_title_overrides to cc_agent;

-- Campeonatos Nacionales de México 2025 (Ensenada, Baja California):
-- doblete élite masculino de Isaac del Toro (CRI 2025-10-23, línea 2025-10-25),
-- vigente hasta la víspera de las ediciones de enero de 2027.
insert into public.champion_title_overrides
  (id, scope, area, discipline, category, gender, "championshipDate", "validUntil", "globalRiderId", notes)
values
  ('cn-mx-2025-itt-male',  'national', 'MX', 'itt',  'elite', 'male', '2025-10-23', '2027-01-07', 'del-toro-isaac', 'Campeonato de México CRI 2025 (Ensenada); vigente hasta la víspera del CN MX CRI 2027 (2027-01-08).'),
  ('cn-mx-2025-road-male', 'national', 'MX', 'road', 'elite', 'male', '2025-10-25', '2027-01-09', 'del-toro-isaac', 'Campeonato de México línea 2025 (Ensenada); vigente hasta la víspera del CN MX línea 2027 (2027-01-10).')
on conflict (id) do update set
  "championshipDate" = excluded."championshipDate",
  "validUntil" = excluded."validUntil",
  "globalRiderId" = excluded."globalRiderId",
  notes = excluded.notes;

create or replace function public.champion_titles()
returns table (
  "raceId" text,
  scope text,
  area text,
  discipline text,
  category text,
  gender text,
  "championshipDate" date,
  "validUntil" date,
  "globalRiderId" text,
  "designKey" text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with champ as (
    select r.id, r.gender, r."startDate"::date as d,
      case r."uciCategory" when 'CN' then 'national' when 'CC' then 'continental' else 'world' end as scope,
      case
        when r."uciCategory" = 'CN' then upper(r."countryCode")
        when r."uciCategory" = 'WC' then 'world'
        when r.name ilike '%Europa%' then 'europe'
        when r.name ilike '%Asia%' then 'asia'
        when r.name ilike '%Panamericano%' then 'americas'
        when r.name ilike '%Oceanía%' then 'oceania'
        when r.name ilike '%África%' then 'africa'
      end as area,
      case when r.name ~* '\mCRI\M'
        or exists (select 1 from race_days d where d."raceId" = r.id and d."primaryType" = 'itt')
        then 'itt' else 'road' end as discipline,
      case when r.name ilike '%sub23%' then 'u23' else 'elite' end as category
    from races r
    where r."uciCategory" in ('CN', 'CC', 'WC')
      and r.gender in ('male', 'female')
      and not coalesce(r."isCancelled", false)
      and r.name !~* '\mCRE\M|relevo'
  ), editions as (
    select c.*, lead(c.d) over (partition by c.scope, c.area, c.discipline, c.category, c.gender order by c.d) as next_d
    from champ c
    where c.area is not null
  )
  select e.id, e.scope, e.area, e.discipline, e.category, e.gender, e.d,
    least(e.next_d, (e.d + interval '13 months')::date) - 1,
    h.gid,
    case e.scope when 'world' then 'world' when 'continental' then 'continental:' || e.area else 'national:' || e.area end
  from editions e
  cross join lateral (
    select s.id
    from race_uci_stages s
    where s."raceId" = e.id and s."keepForWeb" and s."classKind" in ('gc', 'stage')
    order by (s."classKind" = 'gc') desc, s."isFinalClassification" desc nulls last
    limit 1
  ) st
  cross join lateral (
    with rows as (
      select x."globalRiderId" as gid, x.rank, x."sortOrder",
        upper(coalesce(m.nationality, f.nationality)) as nat
      from race_uci_results x
      left join riders_men m on m.id = x."globalRiderId"
      left join riders_women f on f.id = x."globalRiderId"
      where x."stageRef" = st.id and x.rank is not null and x.irm is null
    ), stop as (
      select min(rank) as r from rows where gid is null
    )
    select rows.gid
    from rows, stop
    where rows.gid is not null
      and (e.scope <> 'national' or rows.nat = e.area)
      and (stop.r is null or rows.rank < stop.r)
    order by rows.rank, rows."sortOrder"
    limit 1
  ) h
  union all
  select o.id, o.scope,
    case o.scope when 'national' then upper(o.area) else o.area end,
    o.discipline, o.category, o.gender, o."championshipDate",
    coalesce(least((nxt.next_d - 1), o."validUntil"), o."validUntil"),
    o."globalRiderId",
    case o.scope when 'world' then 'world' when 'continental' then 'continental:' || o.area else 'national:' || upper(o.area) end
  from public.champion_title_overrides o
  left join lateral (
    select min(c.d) as next_d
    from champ c
    where c.scope = o.scope
      and c.area = case o.scope when 'national' then upper(o.area) else o.area end
      and c.discipline = o.discipline
      and c.category = o.category
      and c.gender = o.gender
      and c.d > o."championshipDate"
  ) nxt on true
$$;

revoke all on function public.champion_titles() from public;
grant execute on function public.champion_titles() to anon, authenticated, cc_agent, cc_publicador;

create or replace function private.champion_titles_sig()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select md5(
    coalesce((select string_agg(concat_ws('|', r.id, r."startDate", r.gender, r.name, r."countryCode", r."isCancelled"), ',' order by r.id)
              from races r where r."uciCategory" in ('CN', 'CC', 'WC')), '')
    || '#' ||
    coalesce((select string_agg(concat_ws('|', s.id, s."updatedAt", s."rowCount", s."keepForWeb"), ',' order by s.id)
              from race_uci_stages s join races r on r.id = s."raceId"
              where r."uciCategory" in ('CN', 'CC', 'WC')), '')
    || '#' ||
    coalesce((select string_agg(concat_ws('|', o.id, o.scope, o.area, o.discipline, o.category, o.gender, o."championshipDate", o."validUntil", o."globalRiderId"), ',' order by o.id)
              from public.champion_title_overrides o), ''))
$$;

revoke all on function private.champion_titles_sig() from public;

-- Limpiar cachés previas para forzar recálculo inmediato con la nueva firma.
delete from private.champion_titles_cache;
delete from private.race_jerseys_cache;
