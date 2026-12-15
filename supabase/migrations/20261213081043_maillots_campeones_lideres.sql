-- Maillots de campeón y de líder junto al nombre (docs/plans/maillots-campeones-lideres.md).

-- Diseños de maillot de campeón: uno por clave (world, continental:<zona>,
-- national:<ISO-2>). Sin fila o sin spec, las apps rellenan el dibujo con la
-- bandera del país.
create table public.champion_jersey_designs (
  "key" text primary key check ("key" ~ '^(world|continental:(europe|asia|americas|oceania|africa)|national:[A-Z]{2})$'),
  spec jsonb,
  status text not null default 'flag' check (status in ('documented', 'flag')),
  description text,
  sources jsonb not null default '[]'::jsonb,
  "updatedAt" timestamptz not null default now()
);
alter table public.champion_jersey_designs enable row level security;
create policy champion_jersey_designs_select_public on public.champion_jersey_designs for select using (true);
grant select on public.champion_jersey_designs to anon, authenticated;
grant select, insert, update, delete on public.champion_jersey_designs to cc_agent;

-- Títulos de campeón con su titular y su vigencia. Un título vale desde el día
-- siguiente al campeonato hasta la víspera de la siguiente edición (UCI
-- 1.3.063, 1.3.068, 1.3.070), con un tope de 13 meses si la siguiente no está
-- en la base. Titular nacional: el primer clasificado con la nacionalidad del
-- país; si antes aparece una fila sin corredor enlazado, no hay titular.
create or replace function public.champion_titles()
returns table (
  "raceId" text, scope text, area text, discipline text, category text, gender text,
  "championshipDate" date, "validUntil" date, "globalRiderId" text, "designKey" text
)
language sql stable security definer set search_path = public, pg_temp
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
$$;

-- Maillots de una carrera, uno por corredor y tabla.
--   stageRef = tabla de race_uci_stages; NULL = estado para Inscritos.
--   jerseyKind = 'leader' (classKind y colorHex de race_classifications;
--   colorHex NULL = sin icono) o 'champion' (designKey).
-- Tabla de etapa: maillots llevados en esa etapa (líderes tras la anterior).
-- Resto de tablas: líderes tras la etapa, con los campeones de la siguiente.
-- Reasignación en el orden de race_classifications.position; el reasignado
-- salta a quien ya lleva maillot o es campeón con maillot en esa etapa.
-- Núcleo: recibe los títulos ya calculados (champion_titles en jsonb) para
-- que la variante por lotes los lea una sola vez.
create or replace function public.race_jerseys_core(p_race_id text, p_titles jsonb)
returns table ("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_race record;
  v_category text;
  v_titles jsonb;
  v_days jsonb;
  v_n int;
  v_classes text[];
  v_colors jsonb;
  v_states jsonb := '[]'::jsonb;  -- v_states->k = {rider: classKind} tras la jornada k (0 = antes de empezar)
  v_assigned jsonb;
  v_ref text;
  v_first boolean;
  v_next_date date;
  v_next_disc text;
  v_last_k int := 0;
  k int;
  c text;
  rr record;
  tb record;
begin
  select r.id, r.gender, r."uciCategory", r."raceFormat", r."endDate"::date as end_d
    into v_race from races r where r.id = p_race_id;
  if not found or v_race.gender not in ('male', 'female') then
    return;
  end if;
  v_category := case when v_race."uciCategory" in ('1.2U', '2.2U') then 'u23' else 'elite' end;

  -- Jornadas de competición en orden, con su modalidad para los campeones.
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'num', d."stageNumber", 'date', d."dateKey"::date,
      'disc', case when d."primaryType" = 'itt' then 'itt' when d."primaryType" = 'ttt' then 'ttt' else 'road' end)
      order by d."dateKey", d."stageNumber"), '[]'::jsonb)
    into v_days
  from race_days d
  where d."raceId" = p_race_id and not coalesce(d."isRestDay", false) and not coalesce(d."isCancelledDay", false);
  v_n := jsonb_array_length(v_days);
  if v_n = 0 then
    -- Carrera sin jornadas publicadas (solo resultados): un día en línea.
    select jsonb_build_array(jsonb_build_object('id', null, 'num', null, 'date', r."startDate"::date, 'disc', 'road'))
      into v_days from races r where r.id = p_race_id and r."startDate" is not null;
    v_n := coalesce(jsonb_array_length(v_days), 0);
    if v_n = 0 then
      return;
    end if;
  end if;

  -- Títulos de los corredores de la carrera (resultados o inscritos).
  select coalesce(jsonb_agg(jsonb_build_object('gid', t."globalRiderId", 'disc', t.discipline,
      'from', t."championshipDate", 'until', t."validUntil", 'key', t."designKey",
      'prio', case t.scope when 'world' then 1 when 'continental' then 2 else 3 end)), '[]'::jsonb)
    into v_titles
  from jsonb_to_recordset(p_titles) as t(scope text, discipline text, category text, gender text,
    "championshipDate" date, "validUntil" date, "globalRiderId" text, "designKey" text)
  where t.gender = v_race.gender and t.category = v_category and t."globalRiderId" is not null
    and (v_race."uciCategory" not in ('WC', 'CC') or t.scope = 'world'
         or (v_race."uciCategory" = 'CC' and t.scope = 'continental'))
    and t."globalRiderId" in (
      select x."globalRiderId" from race_uci_results x join race_uci_stages s on s.id = x."stageRef"
      where s."raceId" = p_race_id
      union
      select sr."globalRiderId" from startlist_riders sr where sr."raceId" = p_race_id);

  -- Clasificaciones con maillot, en orden de reasignación.
  if v_race."raceFormat" <> 'one_day' then
    select array_agg(k2 order by pos), jsonb_object_agg(k2, color)
      into v_classes, v_colors
    from (
      select s."classKind" as k2,
        coalesce(min(rc.position), case s."classKind" when 'gc' then 1 when 'points' then 2 when 'kom' then 3 else 4 end) as pos,
        min(rc."colorHex") as color
      from race_uci_stages s
      left join race_classifications rc on rc."raceId" = s."raceId" and rc."classKind" = s."classKind"
      where s."raceId" = p_race_id and s."keepForWeb" and s."classKind" in ('gc', 'points', 'kom', 'youth')
      group by s."classKind"
    ) q;
  end if;

  -- Estados de líderes tras cada jornada.
  v_states := jsonb_build_array('{}'::jsonb);
  for k in 1..v_n loop
    v_assigned := '{}'::jsonb;
    if k < v_n then
      v_next_date := (v_days->k->>'date')::date;
      v_next_disc := v_days->k->>'disc';
    else
      v_next_date := coalesce(v_race.end_d, (v_days->(v_n - 1)->>'date')::date) + 1;
      v_next_disc := 'road';
    end if;
    foreach c in array coalesce(v_classes, '{}'::text[]) loop
      -- Última tabla publicada de la clase hasta la jornada k; la final, si k es la última.
      select s.id into v_ref
      from race_uci_stages s
      left join lateral (
        select (e.ord)::int as ord from jsonb_array_elements(v_days) with ordinality e(val, ord)
        where e.val->>'id' = s."raceDayId"
          or (s."raceDayId" is null and (e.val->>'num')::int = s."stageNumber")) p on true
      where s."raceId" = p_race_id and s."keepForWeb" and s."classKind" = c
        and ((s."isFinalClassification" and k = v_n) or p.ord <= k)
      order by s."isFinalClassification" desc nulls last, p.ord desc nulls last
      limit 1;
      if v_ref is null then
        continue;
      end if;
      v_first := true;
      for rr in
        select x."globalRiderId" as gid
        from race_uci_results x
        where x."stageRef" = v_ref and x.rank is not null and x.irm is null
        order by x.rank, x."sortOrder"
      loop
        exit when rr.gid is null;
        if v_assigned ? rr.gid then
          v_first := false;
          continue;
        end if;
        if not v_first and exists (
          select 1 from jsonb_array_elements(v_titles) ti
          where ti->>'gid' = rr.gid and ti->>'disc' = v_next_disc and v_next_disc <> 'ttt'
            and (ti->>'from')::date < v_next_date and v_next_date <= (ti->>'until')::date) then
          continue;
        end if;
        v_assigned := v_assigned || jsonb_build_object(rr.gid, c);
        exit;
      end loop;
    end loop;
    v_states := v_states || jsonb_build_array(v_assigned);
    if v_assigned <> '{}'::jsonb then
      v_last_k := k;
    end if;
  end loop;

  -- Filas por tabla publicada y una más para Inscritos (stageRef NULL).
  for tb in
    select s.id as ref, s."classKind" as ck, s."isFinalClassification" as fin, p.ord
    from race_uci_stages s
    left join lateral (
      select (e.ord)::int as ord from jsonb_array_elements(v_days) with ordinality e(val, ord)
      where e.val->>'id' = s."raceDayId"
        or (s."raceDayId" is null and (e.val->>'num')::int = s."stageNumber")) p on true
    where s."raceId" = p_race_id and s."keepForWeb" and s."classKind" <> 'teams'
    union all
    select null, null, false, null
  loop
    if tb.ref is null then
      k := v_last_k;                                  -- Inscritos: tras la última jornada con líderes
    elsif v_race."raceFormat" = 'one_day' then
      k := 0;
    elsif tb.fin then
      k := v_n;
    elsif tb.ord is null then
      continue;
    elsif tb.ck = 'stage' then
      k := tb.ord - 1;                                 -- llevados durante la etapa
    else
      k := tb.ord;                                     -- tras la etapa
    end if;
    if k < v_n then
      v_next_date := (v_days->k->>'date')::date;
      v_next_disc := v_days->k->>'disc';
    else
      v_next_date := coalesce(v_race.end_d, (v_days->(v_n - 1)->>'date')::date) + 1;
      v_next_disc := 'road';
    end if;
    v_assigned := v_states->k;

    return query
    with riders as (
      select distinct x."globalRiderId" as gid
      from race_uci_results x
      where tb.ref is not null and x."stageRef" = tb.ref and x."globalRiderId" is not null
      union
      select distinct sr."globalRiderId"
      from startlist_riders sr
      where tb.ref is null and sr."raceId" = p_race_id and sr."globalRiderId" is not null
    ), champs as (
      select distinct on (ti->>'gid') ti->>'gid' as gid, ti->>'key' as dkey
      from jsonb_array_elements(v_titles) ti
      where ti->>'disc' = v_next_disc and v_next_disc <> 'ttt'
        and (ti->>'from')::date < v_next_date and v_next_date <= (ti->>'until')::date
      order by ti->>'gid', (ti->>'prio')::int
    )
    select tb.ref, r.gid,
      case when v_assigned ? r.gid then 'leader' else 'champion' end,
      v_assigned->>r.gid,
      case when v_assigned ? r.gid then 'leader:' || (v_assigned->>r.gid) else ch.dkey end,
      case when v_assigned ? r.gid then v_colors->>(v_assigned->>r.gid) end
    from riders r
    left join champs ch on ch.gid = r.gid
    where v_assigned ? r.gid or ch.dkey is not null;
  end loop;
end;
$$;

create or replace function public.race_jerseys(p_race_id text)
returns table ("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select j.* from public.race_jerseys_core(p_race_id,
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.champion_titles() t)) j
$$;

-- Variante por lotes para el prerender de la web: una fila por carrera y tabla.
create or replace function public.race_jerseys_for_races(p_race_ids text[])
returns table ("raceId" text, "stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_titles jsonb;
  v_id text;
begin
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_titles from public.champion_titles() t;
  foreach v_id in array coalesce(p_race_ids, '{}'::text[]) loop
    return query select v_id, j.* from public.race_jerseys_core(v_id, v_titles) j;
  end loop;
end;
$$;

revoke all on function public.champion_titles() from public;
revoke all on function public.race_jerseys_core(text, jsonb) from public;
revoke all on function public.race_jerseys(text) from public;
revoke all on function public.race_jerseys_for_races(text[]) from public;
grant execute on function public.champion_titles() to anon, authenticated, cc_agent;
grant execute on function public.race_jerseys(text) to anon, authenticated, cc_agent;
grant execute on function public.race_jerseys_for_races(text[]) to anon, authenticated, cc_agent;
