-- Caché de los maillots (docs/plans/maillots-campeones-lideres.md, «Carga»).
-- race_jerseys costaba 0,1-0,2 s por llamada (la mitad, champion_titles) y lo
-- piden la web y las apps en cada carga y refresco de Resultados e Inscritos.
-- Con la caché, cada carrera se recalcula solo cuando cambia su firma: sus
-- clasificaciones (id, updatedAt, rowCount), jornadas, colores, lista de
-- inscritos o los títulos de campeón; con más de un día, también. Una sola
-- sesión recalcula a la vez (bloqueo consultivo); las demás reciben la última
-- copia guardada. Ninguna escritura toca tablas del worker de resultados.

create table private.champion_titles_cache (
  id boolean primary key default true check (id),
  sig text not null,
  titles jsonb not null,
  "computedAt" timestamptz not null default now()
);

create table private.race_jerseys_cache (
  "raceId" text primary key,
  sig text not null,
  rows jsonb not null,
  "computedAt" timestamptz not null default now()
);

grant select on private.champion_titles_cache, private.race_jerseys_cache to cc_agent;

-- Firma de los títulos: clasificaciones y fichas de los campeonatos.
create or replace function private.champion_titles_sig()
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select md5(
    coalesce((select string_agg(concat_ws('|', r.id, r."startDate", r.gender, r.name, r."countryCode", r."isCancelled"), ',' order by r.id)
              from races r where r."uciCategory" in ('CN', 'CC', 'WC')), '')
    || '#' ||
    coalesce((select string_agg(concat_ws('|', s.id, s."updatedAt", s."rowCount", s."keepForWeb"), ',' order by s.id)
              from race_uci_stages s join races r on r.id = s."raceId"
              where r."uciCategory" in ('CN', 'CC', 'WC')), ''))
$$;

-- Títulos en jsonb, de la caché si sigue vigente. En una transacción de solo
-- lectura (GET de PostgREST) calcula sin guardar.
create or replace function private.champion_titles_json()
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp
as $$
declare
  v_sig text := private.champion_titles_sig();
  v_titles jsonb;
begin
  select c.titles into v_titles from private.champion_titles_cache c
   where c.sig = v_sig and c."computedAt" > now() - interval '1 day';
  if v_titles is not null then
    return v_titles;
  end if;
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_titles from public.champion_titles() t;
  begin
    insert into private.champion_titles_cache (id, sig, titles, "computedAt") values (true, v_sig, v_titles, now())
    on conflict (id) do update set sig = excluded.sig, titles = excluded.titles, "computedAt" = excluded."computedAt";
  exception when read_only_sql_transaction then
    null;
  end;
  return v_titles;
end;
$$;

-- Firma de una carrera.
create or replace function private.race_jerseys_sig(p_race_id text, p_titles_sig text)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select md5(concat_ws('#',
    p_titles_sig,
    (select concat_ws('|', r.gender, r."uciCategory", r."raceFormat", r."startDate", r."endDate", r."startlistImportedAt")
       from races r where r.id = p_race_id),
    (select string_agg(concat_ws('|', s.id, s."updatedAt", s."rowCount", s."keepForWeb"), ',' order by s.id)
       from race_uci_stages s where s."raceId" = p_race_id),
    (select string_agg(concat_ws('|', d.id, d."dateKey", d."stageNumber", d."primaryType", d."isRestDay", d."isCancelledDay"), ',' order by d.id)
       from race_days d where d."raceId" = p_race_id),
    (select string_agg(concat_ws('|', c."classKind", c.position, c."colorHex"), ',' order by c."classKind")
       from race_classifications c where c."raceId" = p_race_id)))
$$;

-- Maillots de una carrera desde la caché o recalculados. `p_store`: guardar el
-- resultado (falso en la variante por lotes del prerender).
create or replace function private.race_jerseys_cached(p_race_id text, p_titles_sig text, p_titles jsonb, p_store boolean)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp
as $$
declare
  v_sig text := private.race_jerseys_sig(p_race_id, p_titles_sig);
  v_cached record;
  v_rows jsonb;
begin
  select c.sig, c.rows, c."computedAt" into v_cached from private.race_jerseys_cache c where c."raceId" = p_race_id;
  if v_cached.sig = v_sig and v_cached."computedAt" > now() - interval '1 day' then
    return v_cached.rows;
  end if;
  -- Otra sesión ya la está recalculando: la última copia, si la hay.
  if p_store and v_cached.rows is not null and not pg_try_advisory_xact_lock(hashtext('race_jerseys:' || p_race_id)) then
    return v_cached.rows;
  end if;
  select coalesce(jsonb_agg(to_jsonb(j)), '[]'::jsonb) into v_rows
    from public.race_jerseys_core(p_race_id, coalesce(p_titles, private.champion_titles_json())) j;
  if p_store then
    begin
      insert into private.race_jerseys_cache ("raceId", sig, rows, "computedAt") values (p_race_id, v_sig, v_rows, now())
      on conflict ("raceId") do update set sig = excluded.sig, rows = excluded.rows, "computedAt" = excluded."computedAt";
    exception when read_only_sql_transaction then
      null;
    end;
  end if;
  return v_rows;
end;
$$;

-- Misma firma pública: las apps y la web la llaman por POST.
create or replace function public.race_jerseys(p_race_id text)
returns table ("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
language sql volatile security definer set search_path = public, pg_temp
as $$
  select x.* from jsonb_to_recordset(
    private.race_jerseys_cached(p_race_id, private.champion_titles_sig(), null, true)
  ) as x("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
$$;

-- Prerender (GET, solo lectura): de la caché si está vigente; si no, calcula
-- sin guardar, con los títulos leídos una vez.
create or replace function public.race_jerseys_for_races(p_race_ids text[])
returns table ("raceId" text, "stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text)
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
    ) as x("stageRef" text, "globalRiderId" text, "jerseyKind" text, "classKind" text, "designKey" text, "colorHex" text);
  end loop;
end;
$$;

revoke all on function private.champion_titles_sig() from public;
revoke all on function private.champion_titles_json() from public;
revoke all on function private.race_jerseys_sig(text, text) from public;
revoke all on function private.race_jerseys_cached(text, text, jsonb, boolean) from public;
grant execute on function public.race_jerseys(text) to anon, authenticated, cc_agent;
grant execute on function public.race_jerseys_for_races(text[]) to anon, authenticated, cc_agent;
