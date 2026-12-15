-- Maillots: filas por jornada para los órdenes de salida, estado final y sin
-- maillots en los campeonatos y las pruebas por selecciones (docs/plans/maillots-campeones-lideres.md).
-- race_jerseys añade la columna
-- isFinal y las filas 'day:<raceDayId>'; cambia su tipo de retorno, así que se
-- rehacen las funciones y se vacía la caché, que guardaba filas sin esos datos.
-- Solo toca objetos de los maillots; ninguna tabla del worker de resultados.

drop function public.race_jerseys_for_races(text[]);
drop function public.race_jerseys(text);
drop function public.race_jerseys_core(text, jsonb);

-- Maillots de una carrera, uno por corredor y tabla.
--   stageRef = tabla de race_uci_stages; NULL = estado para Inscritos;
--   'day:<raceDayId>' = maillots llevados en esa jornada (orden de salida):
--   líderes tras la jornada anterior o, si aún no hay resultados, los últimos
--   conocidos; campeones de la modalidad y la fecha de esa jornada.
--   isFinal = estado tras la última jornada (la app dice «Ganador» en lugar de
--   «Líder», salvo en jóvenes).
--   jerseyKind = 'leader' (classKind y colorHex de race_classifications;
--   colorHex NULL = sin icono) o 'champion' (designKey).
-- Tabla de etapa: maillots llevados en esa etapa (líderes tras la anterior).
-- Resto de tablas: líderes tras la etapa, con los campeones de la siguiente.
-- Reasignación en el orden de race_classifications.position; el reasignado
-- salta a quien ya lleva maillot o es campeón con maillot en esa etapa.
-- Núcleo: recibe los títulos ya calculados (champion_titles en jsonb) para
-- que la variante por lotes los lea una sola vez.
create function public.race_jerseys_core(p_race_id text, p_titles jsonb)
returns table ("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text, "isFinal" boolean)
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
  v_day int;
  c text;
  rr record;
  tb record;
begin
  select r.id, r.gender, r."uciCategory", r."eventClass", r."raceFormat", r."endDate"::date as end_d
    into v_race from races r where r.id = p_race_id;
  if not found or v_race.gender not in ('male', 'female') then
    return;
  end if;
  -- Campeonatos y pruebas por selecciones (nacionales, continentales,
  -- Mundiales y juegos continentales, regionales y olímpicos): sin maillots,
  -- por decisión de Dani.
  if v_race."uciCategory" in ('CN', 'CC', 'WC') or v_race."eventClass" is not null then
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
    select s.id as ref, s."classKind" as ck, s."isFinalClassification" as fin, p.ord, null::text as day_id
    from race_uci_stages s
    left join lateral (
      select (e.ord)::int as ord from jsonb_array_elements(v_days) with ordinality e(val, ord)
      where e.val->>'id' = s."raceDayId"
        or (s."raceDayId" is null and (e.val->>'num')::int = s."stageNumber")) p on true
    where s."raceId" = p_race_id and s."keepForWeb" and s."classKind" <> 'teams'
    union all
    select null, null, false, null, null
    union all
    select null, null, false, (e.ord)::int, e.val->>'id'
    from jsonb_array_elements(v_days) with ordinality e(val, ord)
    where e.val->>'id' is not null
  loop
    v_day := null;
    if tb.day_id is not null then
      v_day := tb.ord - 1;                             -- jornada del orden de salida
      k := least(v_day, v_last_k);                     -- líderes llevados en ella o, sin resultados, los últimos
    elsif tb.ref is null then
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
    if v_day is not null then
      v_next_date := (v_days->v_day->>'date')::date;
      v_next_disc := v_days->v_day->>'disc';
    elsif k < v_n then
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
    select coalesce(tb.ref, 'day:' || tb.day_id), r.gid,
      case when v_assigned ? r.gid then 'leader' else 'champion' end,
      v_assigned->>r.gid,
      case when v_assigned ? r.gid then 'leader:' || (v_assigned->>r.gid) else ch.dkey end,
      case when v_assigned ? r.gid then v_colors->>(v_assigned->>r.gid) end,
      v_day is null and k = v_n and v_race."raceFormat" <> 'one_day'
    from riders r
    left join champs ch on ch.gid = r.gid
    where v_assigned ? r.gid or ch.dkey is not null;
  end loop;
end;
$$;

-- Las apps y la web la llaman por POST.
create function public.race_jerseys(p_race_id text)
returns table ("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text, "isFinal" boolean)
language sql volatile security definer set search_path = public, pg_temp
as $$
  select x.* from jsonb_to_recordset(
    private.race_jerseys_cached(p_race_id, private.champion_titles_sig(), null, true)
  ) as x("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text, "isFinal" boolean)
$$;

-- Prerender (GET, solo lectura): de la caché si está vigente; si no, calcula
-- sin guardar, con los títulos leídos una vez.
create function public.race_jerseys_for_races(p_race_ids text[])
returns table ("raceId" text, "stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text, "isFinal" boolean)
language plpgsql volatile security definer set search_path = public, pg_temp
as $$
declare
  v_titles_sig text := private.champion_titles_sig();
  v_titles jsonb := private.champion_titles_json();
  v_id text;
begin
  foreach v_id in array coalesce(p_race_ids, '{}'::text[]) loop
    return query select v_id, x.* from jsonb_to_recordset(
      private.race_jerseys_cached(v_id, v_titles_sig, v_titles, false)
    ) as x("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text, "isFinal" boolean);
  end loop;
end;
$$;

-- Firma de una carrera, ahora con su clase de evento.
create or replace function private.race_jerseys_sig(p_race_id text, p_titles_sig text)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select md5(concat_ws('#',
    p_titles_sig,
    (select concat_ws('|', r.gender, r."uciCategory", r."eventClass", r."raceFormat", r."startDate", r."endDate", r."startlistImportedAt")
       from races r where r.id = p_race_id),
    (select string_agg(concat_ws('|', s.id, s."updatedAt", s."rowCount", s."keepForWeb"), ',' order by s.id)
       from race_uci_stages s where s."raceId" = p_race_id),
    (select string_agg(concat_ws('|', d.id, d."dateKey", d."stageNumber", d."primaryType", d."isRestDay", d."isCancelledDay"), ',' order by d.id)
       from race_days d where d."raceId" = p_race_id),
    (select string_agg(concat_ws('|', c."classKind", c.position, c."colorHex"), ',' order by c."classKind")
       from race_classifications c where c."raceId" = p_race_id)))
$$;

delete from private.race_jerseys_cache;

revoke all on function public.race_jerseys_core(text, jsonb) from public;
revoke all on function public.race_jerseys(text) from public;
revoke all on function public.race_jerseys_for_races(text[]) from public;
grant execute on function public.race_jerseys(text) to anon, authenticated, cc_agent;
grant execute on function public.race_jerseys_for_races(text[]) to anon, authenticated, cc_agent;
