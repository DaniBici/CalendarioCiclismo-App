-- Widgets de socios v1: carreras y etapas sin resultados en el selector.
--
-- Para preparar la noticia antes de la carrera (las de 2027 aún no tienen
-- resultados), partner_key_races ofrece las carreras del año sin exigir
-- resultados, solo las del género del equipo del socio, y sus etapas desde
-- race_days (más la clasificación final en las vueltas), con hasResults por
-- carrera y etapa. Sin búsqueda: las del equipo y las que empiezan o terminan
-- entre 21 días atrás y 45 días adelante. cc_embed_v1_by_embed usa las mismas
-- etapas para el número y el sufijo, y sin clasificaciones en una carrera que no
-- ha terminado devuelve refreshAfter 900. El aviso de cambio (la carrera entra en
-- la lista vigilada al crear el widget) actualiza la noticia cuando llegan los
-- resultados.

-- Etapas de una carrera: jornadas con número (sin descansos) y, en las vueltas,
-- la clasificación final; hasResults si ya hay clasificaciones publicadas.
create or replace function private.cc_embed_race_days(p_race_id text)
returns table ("raceDayId" text, "stageNumber" integer, suffix text, date text, final boolean, "hasResults" boolean)
language sql stable set search_path = '' as $$
  with days as (
    select d.id, d."stageNumber", d."dateKey",
           case when count(*) over (partition by d."stageNumber") > 1
                then chr(64 + row_number() over (partition by d."stageNumber" order by d."dateKey", d."neutralStartTimeUtc" nulls last, d.id)::integer)
                else '' end as suffix
    from public.race_days d
    where d."raceId" = p_race_id and not coalesce(d."isRestDay", false) and d."stageNumber" is not null
  ),
  pub as (
    select s."raceDayId", (s."raceDayId" is null and s."stageNumber" is null) as final
    from public.race_uci_stages s
    where s."raceId" = p_race_id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0
  )
  select x.* from (
    select d.id, d."stageNumber", d.suffix, d."dateKey", false,
           exists (select 1 from pub where pub."raceDayId" = d.id)
    from days d
    union all
    select null, null, '', (select max(d2."dateKey") from days d2), true, exists (select 1 from pub where pub.final)
    from public.races r
    where r.id = p_race_id and r."raceFormat" <> 'one_day'
  ) x ("raceDayId", "stageNumber", suffix, date, final, "hasResults")
  order by x.final, x."stageNumber", x.suffix;
$$;

revoke all on function private.cc_embed_race_days(text) from public, anon, authenticated;
grant execute on function private.cc_embed_race_days(text) to cc_agent;

create or replace function public.partner_key_races(p_year integer, p_query text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_gender text;
begin
  -- Solo carreras del género del equipo del socio (si se conoce).
  select coalesce(ts.gender, t.gender) into v_gender
  from public.teams t
  left join public.team_seasons ts on ts."teamId" = t.id and ts.year = p_year
  where t.id = v_partner."teamId";
  return jsonb_build_object(
    'partner', jsonb_build_object('id', v_partner.id, 'name', v_partner.name, 'tier', v_partner.tier,
                                  'teamId', v_partner."teamId", 'defaultLang', v_partner."defaultLang"),
    'year', p_year,
    'races', coalesce((
      select jsonb_agg(x.obj order by x.has_team desc, x."startDate" desc, x.name)
      from (
        select r.name, r."startDate",
               exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = v_partner."teamId") as has_team,
               jsonb_build_object(
                 'raceId', r.id, 'slug', r.slug, 'name', r.name, 'format', r."raceFormat",
                 'startDate', r."startDate", 'endDate', r."endDate", 'uciCategory', r."uciCategory",
                 'countryCode', r."countryCode", 'gender', r.gender,
                 'hasResults', exists (select 1 from public.race_uci_stages s
                                       where s."raceId" = r.id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0),
                 'hasTeam', exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = v_partner."teamId"),
                 'stages', case when r."raceFormat" = 'one_day' then '[]'::jsonb else coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'key', coalesce(s."raceDayId", 'final'), 'stageNumber', s."stageNumber",
                            'suffix', s.suffix, 'date', s.date, 'final', s.final, 'hasResults', s."hasResults"))
                   from private.cc_embed_race_days(r.id) s
                 ), '[]'::jsonb) end
               ) as obj
        from public.races r
        where r.year = p_year
          and not coalesce(r."isCancelled", false)
          and (v_gender is null or r.gender = v_gender)
          and (
            case when v_query is not null
              then extensions.unaccent(lower(r.name)) like '%' || extensions.unaccent(lower(v_query)) || '%'
                   or extensions.unaccent(lower(coalesce(r."nameEn", ''))) like '%' || extensions.unaccent(lower(v_query)) || '%'
              else exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = v_partner."teamId")
                   or r."startDate"::date between v_today - 21 and v_today + 45
                   or r."endDate"::date between v_today - 21 and v_today + 45
            end)
        limit 400
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.cc_embed_v1_by_embed(p_embed_id text, p_lang text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_embed private.partner_embeds;
  v_partner private.partners;
  v_race public.races;
  v_lang text;
  v_scope text;
  v_day text;
  v_hide boolean;
  v_stage_ids text[];
  v_last_day text;
  v_stage_number integer;
  v_suffix text := '';
  v_date text;
  v_segment text;
  v_base text;
  v_race_url text;
  v_classes jsonb;
  v_refresh integer;
  v_now timestamptz := now();
  v_rd public.race_days;
  v_stages integer;
begin
  select * into v_embed from private.partner_embeds where id = p_embed_id;
  if not found then
    raise exception using errcode = '22023', message = 'Widget desconocido';
  end if;
  select * into v_partner from private.partners where id = v_embed."partnerId";
  select * into v_race from public.races where id = v_embed.config ->> 'raceId';
  v_lang := case when p_lang in ('es', 'en', 'it') then p_lang else v_partner."defaultLang" end;
  v_scope := v_embed.config ->> 'scope';
  v_day := v_embed.config ->> 'raceDayId';
  v_hide := coalesce((v_embed.config ->> 'hideNonFinishers')::boolean, false);

  -- Clasificaciones del alcance. En la última etapa, las generales finales
  -- sustituyen a las del día del mismo tipo (como la web).
  select max(d.id) filter (where d."dateKey" = (select max(d2."dateKey") from public.race_days d2
                                               join public.race_uci_stages s2 on s2."raceDayId" = d2.id
                                               where d2."raceId" = v_race.id and s2."keepForWeb"))
    into v_last_day
  from public.race_days d where d."raceId" = v_race.id;

  with cand as (
    select s.*
    from public.race_uci_stages s
    where s."raceId" = v_race.id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0
      and case v_scope
            when 'race' then true
            when 'final' then s."stageNumber" is null and s."raceDayId" is null
            else s."raceDayId" = v_day
                 or (v_day = v_last_day and s."stageNumber" is null and s."raceDayId" is null)
          end
  ),
  pick as (
    select distinct on (case when v_scope = 'race' and c."classKind" in ('gc', 'stage') then 'race' else c."classKind" end) c.id
    from cand c
    order by case when v_scope = 'race' and c."classKind" in ('gc', 'stage') then 'race' else c."classKind" end,
             (c."stageNumber" is null and c."raceDayId" is null) desc,
             (c."classKind" = 'gc') desc,
             c."isFinalClassification" desc, c.id
  )
  select array_agg(id) into v_stage_ids from pick;

  -- Enlace a la página de resultados de CC del alcance.
  if v_scope = 'stage' then
    select s."stageNumber", s.suffix, s.date into v_stage_number, v_suffix, v_date
    from private.cc_embed_race_days(v_race.id) s where s."raceDayId" = v_day;
  end if;
  v_segment := case
    when v_scope <> 'stage' or v_stage_number is null then ''
    when v_stage_number = 0 then case when v_lang = 'es' then 'prologo/' else 'prologue/' end
    else case when v_lang = 'es' then 'etapa-' else 'stage-' end || v_stage_number || lower(coalesce(v_suffix, '')) || '/'
  end;
  v_base := case when v_lang = 'es'
    then 'https://calendariociclismo.app/resultados/' || v_race.slug || '/'
    else 'https://calendariociclismo.app/en/results/' || coalesce(nullif(v_race."slugEn", ''), v_race.slug) || '/' end;
  v_race_url := v_base || v_segment;

  -- Jornada del alcance (etapa elegida o la única de una carrera de un día) y
  -- número de etapas, para la línea de datos de la cabecera.
  if v_scope = 'stage' then
    select * into v_rd from public.race_days where id = v_day;
  elsif v_scope = 'race' then
    select * into v_rd from public.race_days d
    where d."raceId" = v_race.id and not coalesce(d."isRestDay", false)
    order by d."dateKey" limit 1;
  end if;
  select count(*) into v_stages from public.race_days d
  where d."raceId" = v_race.id and d."stageNumber" is not null and not coalesce(d."isRestDay", false);

  with st as (
    select s.*,
           case when v_scope = 'race' and s."classKind" in ('gc', 'stage') then 'race' else s."classKind" end as kind,
           case when s."classKind" = 'stage' or (v_scope = 'race' and s."classKind" = 'gc') then 0
                else coalesce(rc.position, array_position(array['gc','points','kom','youth','teams'], s."classKind") + 10) end as pos,
           rc."labelEs", rc."labelEn", rc."colorHex" as rc_color,
           (s.updating and (s."updatingUntil" is null or s."updatingUntil" > v_now)) as is_updating
    from public.race_uci_stages s
    left join public.race_classifications rc on rc."raceId" = s."raceId" and rc."classKind" = s."classKind"
    where s.id = any(coalesce(v_stage_ids, '{}'))
  ),
  rows_all as (
    select r.*,
           (r.irm is not null and r.irm in ('DNF', 'ABD', 'DNS', 'OTL', 'DSQ')) as non_finisher,
           (r."teamId" is not null and r."teamId" = v_partner."teamId") as is_partner,
           row_number() over (partition by r."stageRef" order by r."sortOrder" nulls last, r.rank nulls last) as ord
    from private.cc_embed_rows(coalesce(v_stage_ids, '{}')) r
  ),
  rows_pick as (
    select ra.*,
           ra.ord <= 3 and ra.rank is not null and not ra.non_finisher as in_top
    from rows_all ra
    where (ra.ord <= 3 and ra.rank is not null and not ra.non_finisher)
       or (v_partner.tier = 'team' and ra.is_partner and not (v_hide and ra.non_finisher))
  ),
  teams_of as (
    select t.id, coalesce(ts.name, t.name) as name, t."teamKind", t."selectionScope", t."countryCode", t."selectionCode",
           coalesce(ts."badgeTorsoSides", t."badgeTorsoSides") as a,
           coalesce(ts."badgeTorsoCenter", t."badgeTorsoCenter") as b,
           coalesce(ts."badgeShorts", t."badgeShorts") as c,
           lg."logoUrl"
    from public.teams t
    left join public.team_seasons ts on ts."teamId" = t.id and ts.year = v_race.year
    left join private.team_season_logos lg on lg."teamId" = t.id and lg.year = v_race.year
    where t.id in (select "teamId" from rows_pick where "teamId" is not null)
  )
  select jsonb_agg(jsonb_build_object(
           'kind', st.kind,
           'label', coalesce(case v_lang when 'es' then st."labelEs" when 'en' then st."labelEn" end,
                             private.cc_embed_class_label(st.kind, v_lang)),
           'colorHex', case when st.kind in ('stage', 'race') or st.rc_color !~* '^#[0-9a-f]{6}$' then null else st.rc_color end,
           'isTeams', st."classKind" = 'teams' or coalesce(st."isTeamEvent", false),
           'raceType', st."raceType",
           'status', st."publicationStatus",
           'updating', st.is_updating,
           'lastSyncedAt', st."lastSyncedAt",
           'officialAt', st."officialAt",
           'total', (select count(*) from rows_all ra where ra."stageRef" = st.id and ra.rank is not null and not ra.non_finisher),
           'url', v_race_url || '#' || st."classKind",
           'rows', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'rank', rp.rank, 'rankText', rp."rankText", 'irm', rp.irm,
                      'rider', case when rp."isTeamRow" then null else jsonb_build_object(
                                 'id', rp."riderId", 'name', rp."riderName", 'nationality', rp.nationality) end,
                      'team', case when rp."teamId" is null and rp."teamName" is null then null else jsonb_build_object(
                                 'id', rp."teamId",
                                 'name', coalesce(tf.name, rp."teamName"),
                                 'isNationalSelection', tf."teamKind" = 'selection' and tf."selectionScope" = 'national',
                                 'countryCode', case when tf."teamKind" = 'selection' then coalesce(tf."selectionCode", tf."countryCode") end,
                                 'stripes', case
                                   when tf.a ~* '^#[0-9a-f]{6}$' and tf.b ~* '^#[0-9a-f]{6}$' and tf.c ~* '^#[0-9a-f]{6}$'
                                    and not (lower(tf.b) = '#ffffff' and lower(tf.a) in ('#000000', '#111111')
                                             and lower(tf.c) in ('#000000', '#111111'))
                                   then jsonb_build_array(lower(tf.a), lower(tf.b), lower(tf.c)) end,
                                 'logoUrl', case when rp.is_partner then tf."logoUrl" end) end,
                      'time', rp."timeText", 'gap', rp."gapText",
                      'points', coalesce(rp.points, case when rp."resultValue" ~ '^\d+$' then rp."resultValue"::integer end),
                      'value', rp."resultValue",
                      'mention', not rp.in_top)
                    order by rp.ord)
             from rows_pick rp left join teams_of tf on tf.id = rp."teamId"
             where rp."stageRef" = st.id
           ), '[]'::jsonb)
         ) order by st.pos, st.kind)
    into v_classes
  from st;

  select case when bool_or(s.updating and (s."updatingUntil" is null or s."updatingUntil" > v_now)) then 300
              when bool_or(s."publicationStatus" = 'provisional') then 600 end
    into v_refresh
  from public.race_uci_stages s where s.id = any(coalesce(v_stage_ids, '{}'));

  -- Sin resultados todavía (carrera o etapa futura, o en curso sin clasificaciones):
  -- la web del socio vuelve a preguntar cada 15 minutos en lugar de cada 24 horas.
  if v_refresh is null and coalesce(array_length(v_stage_ids, 1), 0) = 0
     and v_race."endDate"::date >= (v_now at time zone 'Europe/Madrid')::date - 1 then
    v_refresh := 900;
  end if;

  perform set_config('response.headers',
    jsonb_build_array(jsonb_build_object('Cache-Control',
      'public, max-age=' || coalesce(v_refresh, 3600)))::text, true);

  return jsonb_build_object(
    'version', 1,
    'generatedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'refreshAfter', v_refresh,
    'lang', v_lang,
    'embedId', v_embed.id,
    'partner', jsonb_build_object('tier', v_partner.tier, 'teamId', v_partner."teamId"),
    'options', jsonb_build_object('hideNonFinishers', v_hide),
    'attribution', jsonb_build_object(
      'text', coalesce(v_partner."attributionText",
                       case v_lang when 'en' then 'In collaboration with' when 'it' then 'In collaborazione con'
                                   else 'Con la colaboración de' end),
      'name', 'Calendario Ciclismo',
      'logoUrl', 'https://calendariociclismo.app/embed/v1/logo-cc.svg',
      'url', v_race_url),
    'race', jsonb_build_object(
      'raceId', v_race.id, 'slug', v_race.slug,
      'name', case when v_lang = 'es' then v_race.name else coalesce(nullif(v_race."nameEn", ''), v_race.name) end,
      'format', v_race."raceFormat", 'gender', v_race.gender, 'year', v_race.year,
      'uciCategory', v_race."uciCategory", 'countryCode', v_race."countryCode",
      'startDate', v_race."startDate", 'endDate', v_race."endDate", 'stageCount', v_stages,
      'day', case when v_rd.id is null then null else jsonb_build_object(
        'date', v_rd."dateKey",
        'start', case when v_lang = 'es' then v_rd."startLocation" else coalesce(nullif(v_rd."startLocationEn", ''), v_rd."startLocation") end,
        'finish', case when v_lang = 'es' then v_rd."finishLocation" else coalesce(nullif(v_rd."finishLocationEn", ''), v_rd."finishLocation") end,
        'distanceKm', v_rd."distanceKm",
        'primaryType', v_rd."primaryType", 'secondaryType', v_rd."secondaryType",
        'countryCode', coalesce(v_rd."countryCode", v_race."countryCode"),
        'cancelled', coalesce(v_rd."isCancelledDay", false)) end,
      'scope', jsonb_build_object('kind', v_scope, 'raceDayId', v_day, 'stageNumber', v_stage_number,
                                  'suffix', nullif(v_suffix, ''), 'date', v_date),
      'url', v_race_url,
      'classifications', coalesce(v_classes, '[]'::jsonb))
  );
end;
$$;

notify pgrst, 'reload schema';
