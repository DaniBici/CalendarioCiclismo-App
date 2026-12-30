-- Widgets de socios v2: resultados de corredor, plantilla del socio, ediciones
-- especiales del equipo y alta de un destino de aviso de socio.
--
-- Cambios compatibles hacia atrás con el plugin v0.1:
--   · private.cc_partner_team_ids(p_team_id): resuelve un equipo y sus
--     ediciones especiales (teams."parentTeamId"). Lo usan partner_key_races y
--     cc_embed_v1_by_embed para destacar al socio y heredar su logo de
--     temporada incluso cuando corre con maillot especial (ej. Tour 2026).
--   · public.cc_embed_v1_by_embed: añade team.jerseyUrl, team.isPartner y
--     partner.teamIds conservando todos los campos existentes.
--   · public.partner_key_team_riders(p_year): plantilla del equipo del socio
--     para mostrar los IDs de corredor en Ajustes → Calendario Ciclismo.
--   · public.partner_key_rider_results(p_rider_id, p_year, p_lang): contrato
--     de resultados de un corredor (temporada actual y, si lleva menos de 5
--     días de competición, también la anterior debajo).
--   · private.change_notice_endpoints + Vault: destino 'socio-wp-2'
--     desactivado hasta que se instale el plugin y se valide /aviso.

create or replace function private.cc_partner_team_ids(p_team_id text)
returns text[]
language sql stable set search_path = '' as $$
  select case when p_team_id is null then '{}'::text[]
              else coalesce((
                select array_agg(t.id)
                from public.teams t
                where t.id = p_team_id or t."parentTeamId" = p_team_id
              ), array[p_team_id]) end;
$$;

revoke all on function private.cc_partner_team_ids(text) from public, anon, authenticated;
grant execute on function private.cc_partner_team_ids(text) to cc_agent;

-- Temporada de resultados de un corredor lista para el widget de ficha.
create or replace function private.cc_embed_rider_season(
  p_rider_id text,
  p_year integer,
  p_lang text,
  p_today date
)
returns jsonb
language sql stable set search_path = '' as $$
  with base as (
    select rsr.*,
           r."nameIt",
           case when p_lang = 'es' then rsr.name
                when p_lang = 'it' then coalesce(nullif(r."nameIt", ''), nullif(rsr."nameEn", ''), rsr.name)
                else coalesce(nullif(rsr."nameEn", ''), rsr.name) end as loc_name,
           case when p_lang = 'es' then rsr.slug
                else coalesce(nullif(rsr."slugEn", ''), rsr.slug) end as loc_slug,
           case when p_lang = 'es' then rsr.route
                else coalesce(nullif(rsr."routeEn", ''), rsr.route) end as loc_route,
           case when p_lang = 'es'
                then 'https://calendariociclismo.app/resultados/' || rsr.slug || '/'
                else 'https://calendariociclismo.app/en/results/' || coalesce(nullif(rsr."slugEn", ''), rsr.slug) || '/' end as loc_url,
           (rsr."uciCategory" in ('CN', 'CC', 'WC') and rsr.name ~* 'sub ?-?23') as is_u23_champ,
           (rsr."raceFormat" = 'stage_race' and rsr.rank is null
            and (rsr."irmStageNumber" is not null
                 or exists (select 1 from jsonb_array_elements(coalesce(rsr.stages, '[]'::jsonb)) st
                            where st ->> 'irm' is not null and st ->> 'irm' = rsr.irm))) as irm_from_stage
    from public.rider_season_results(p_rider_id, p_year) rsr
    join public.races r on r.id = rsr."raceId"
  ),
  calc as (
    select b.*,
           case when b.is_u23_champ then 0
                when b."raceFormat" <> 'stage_race' then
                  case when b.rank = 1 and (case when b.irm_from_stage then null else b.irm end) is null then 1 else 0 end
                else
                  (case when b.rank = 1
                         and (case when b.irm_from_stage then null else b.irm end) is null
                         and (b."endDate" is null or left(b."endDate", 10)::date <= p_today)
                        then 1 else 0 end)
                  + coalesce((select count(*)::int
                              from jsonb_array_elements(coalesce(b.stages, '[]'::jsonb)) st
                              where (st ->> 'rank')::int = 1
                                and nullif(st ->> 'irm', '') is null), 0)
           end as race_wins
    from base b
  )
  select jsonb_build_object(
    'year', p_year,
    'racesCount', count(*)::int,
    'raceDays', coalesce(sum(c."raceDays"), 0)::int,
    'wins', coalesce(sum(c.race_wins), 0)::int,
    'uciPoints', coalesce(sum(c."totalUciPoints"), 0),
    'raceIds', coalesce(jsonb_agg(distinct c."raceId") filter (where c."raceId" is not null), '[]'::jsonb),
    'results', coalesce(jsonb_agg(jsonb_build_object(
      'raceId', c."raceId",
      'slug', c.loc_slug,
      'name', c.loc_name,
      'startDate', c."startDate",
      'endDate', c."endDate",
      'raceFormat', c."raceFormat",
      'gender', c.gender,
      'uciCategory', c."uciCategory",
      'countryCode', c."countryCode",
      'hideFlag', coalesce(c."hideFlag", false),
      'rank', c.rank,
      'irm', c.irm,
      'irmStageNumber', c."irmStageNumber",
      'uciPoints', c."uciPoints",
      'totalUciPoints', c."totalUciPoints",
      'raceDays', c."raceDays",
      'timeTrial', c."timeTrial",
      'route', c.loc_route,
      'url', c.loc_url,
      'jersey', c.jersey,
      'classifications', coalesce(c.classifications, '[]'::jsonb),
      'stages', coalesce((
        select jsonb_agg(
          st || jsonb_build_object(
            'route', case when p_lang = 'es' then st ->> 'route'
                          else coalesce(nullif(st ->> 'routeEn', ''), st ->> 'route') end
          )
        )
        from jsonb_array_elements(coalesce(c.stages, '[]'::jsonb)) st
      ), '[]'::jsonb)
    ) order by c."startDate" desc, c.loc_name), '[]'::jsonb)
  )
  from calc c;
$$;

revoke all on function private.cc_embed_rider_season(text, integer, text, date) from public, anon, authenticated;
grant execute on function private.cc_embed_rider_season(text, integer, text, date) to cc_agent;

-- Plantilla del socio para una temporada (lista de IDs en Ajustes de WordPress).
create or replace function public.partner_key_team_riders(p_year integer default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_now_year integer := extract(year from (now() at time zone 'Europe/Madrid'))::integer;
  v_year integer := coalesce(p_year, v_now_year);
  v_riders jsonb;
begin
  if v_partner.tier <> 'team' or v_partner."teamId" is null then
    raise exception using errcode = '42501', message = 'Disponible solo para socios de equipo';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'riderId', r."riderId",
    'firstName', r."firstName",
    'lastName', r."lastName",
    'name', btrim(concat_ws(' ', r."firstName", r."lastName")),
    'nationality', r.nationality,
    'gender', r."riderGender",
    'url', 'https://calendariociclismo.app/corredores/' || r."riderId" || '/'
  ) order by r."lastName", r."firstName"), '[]'::jsonb)
    into v_riders
  from public.season_team_riders(v_year, v_partner."teamId") r;

  -- Si se llama sin año a final de temporada y aún no hay filas, probar la siguiente.
  if p_year is null and jsonb_array_length(v_riders) = 0 then
    v_year := v_now_year + 1;
    select coalesce(jsonb_agg(jsonb_build_object(
      'riderId', r."riderId",
      'firstName', r."firstName",
      'lastName', r."lastName",
      'name', btrim(concat_ws(' ', r."firstName", r."lastName")),
      'nationality', r.nationality,
      'gender', r."riderGender",
      'url', 'https://calendariociclismo.app/corredores/' || r."riderId" || '/'
    ) order by r."lastName", r."firstName"), '[]'::jsonb)
      into v_riders
    from public.season_team_riders(v_year, v_partner."teamId") r;
  end if;

  return jsonb_build_object(
    'partner', jsonb_build_object('id', v_partner.id, 'name', v_partner.name, 'tier', v_partner.tier,
                                  'teamId', v_partner."teamId", 'defaultLang', v_partner."defaultLang"),
    'year', v_year,
    'riders', v_riders
  );
end;
$$;

revoke all on function public.partner_key_team_riders(integer) from public, authenticated;
grant execute on function public.partner_key_team_riders(integer) to anon, cc_agent;

-- Resultados de un corredor para su ficha en la web del equipo socio.
-- Si la temporada en curso tiene menos de 5 días de competición, incluye también
-- la temporada anterior debajo (igual que las fichas de calendariociclismo.app).
create or replace function public.partner_key_rider_results(
  p_rider_id text,
  p_year integer default null,
  p_lang text default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_now timestamptz := now();
  v_today date := (v_now at time zone 'Europe/Madrid')::date;
  v_year integer := coalesce(p_year, extract(year from v_today)::integer);
  v_lang text := case when p_lang in ('es', 'en', 'it') then p_lang else v_partner."defaultLang" end;
  v_rider_id text := lower(btrim(coalesce(p_rider_id, '')));
  v_first text;
  v_last text;
  v_nat text;
  v_gender text;
  v_primary jsonb;
  v_prev jsonb;
  v_seasons jsonb := '[]'::jsonb;
  v_race_ids text[];
  v_active_race_ids text[];
  v_all_race_ids text[];
  v_refresh integer;
  v_rider_url text;
begin
  if v_partner.tier <> 'team' or v_partner."teamId" is null then
    raise exception using errcode = '42501', message = 'Disponible solo para socios de equipo';
  end if;
  if v_rider_id = '' then
    raise exception using errcode = '22023', message = 'Falta p_rider_id';
  end if;

  select m."firstName", m."lastName", m.nationality, 'male'
    into v_first, v_last, v_nat, v_gender
  from public.riders_men m
  where m.id = v_rider_id;

  if not found then
    select w."firstName", w."lastName", w.nationality, 'female'
      into v_first, v_last, v_nat, v_gender
    from public.riders_women w
    where w.id = v_rider_id;
  end if;

  if not found then
    raise exception using errcode = '22023', message = 'Corredor desconocido';
  end if;

  v_primary := private.cc_embed_rider_season(v_rider_id, v_year, v_lang, v_today);

  if coalesce((v_primary ->> 'raceDays')::int, 0) < 5 and v_year > 2025 then
    v_prev := private.cc_embed_rider_season(v_rider_id, v_year - 1, v_lang, v_today);
  end if;

  if coalesce((v_primary ->> 'racesCount')::int, 0) > 0 then
    v_seasons := v_seasons || jsonb_build_array(v_primary - 'raceIds');
  end if;
  if v_prev is not null and coalesce((v_prev ->> 'racesCount')::int, 0) > 0 then
    v_seasons := v_seasons || jsonb_build_array(v_prev - 'raceIds');
  end if;

  select coalesce(array_agg(distinct rid), '{}')
    into v_race_ids
  from (
    select jsonb_array_elements_text(coalesce(v_primary -> 'raceIds', '[]'::jsonb)) as rid
    union
    select jsonb_array_elements_text(coalesce(v_prev -> 'raceIds', '[]'::jsonb)) as rid
  ) x;

  -- Carreras en curso o recién terminadas donde figura inscrito el corredor.
  select coalesce(array_agg(distinct r.id), '{}')
    into v_active_race_ids
  from public.startlist_riders sr
  join public.races r on r.id = sr."raceId"
  where sr."globalRiderId" = v_rider_id
    and not coalesce(r."isCancelled", false)
    and r."startDate"::date <= v_today + 1
    and coalesce(r."endDate", r."startDate")::date >= v_today - 1;

  select coalesce(array_agg(distinct rid), '{}')
    into v_all_race_ids
  from unnest(coalesce(v_race_ids, '{}') || coalesce(v_active_race_ids, '{}')) as rid;

  select case when bool_or(s.updating and (s."updatingUntil" is null or s."updatingUntil" > v_now)) then 300
              when bool_or(s."publicationStatus" = 'provisional') then 600 end
    into v_refresh
  from public.race_uci_stages s
  where s."raceId" = any(coalesce(v_all_race_ids, '{}'))
    and s."keepForWeb";

  if v_refresh is null and coalesce(array_length(v_active_race_ids, 1), 0) > 0 then
    v_refresh := 600;
  end if;

  v_rider_url := case when v_lang = 'es'
    then 'https://calendariociclismo.app/corredores/' || v_rider_id || '/'
    else 'https://calendariociclismo.app/en/riders/' || v_rider_id || '/' end;

  return jsonb_build_object(
    'version', 1,
    'generatedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'refreshAfter', v_refresh,
    'lang', v_lang,
    'primaryYear', v_year,
    'partner', jsonb_build_object('id', v_partner.id, 'name', v_partner.name, 'tier', v_partner.tier,
                                  'teamId', v_partner."teamId"),
    'rider', jsonb_build_object(
      'id', v_rider_id,
      'firstName', v_first,
      'lastName', v_last,
      'name', btrim(concat_ws(' ', v_first, v_last)),
      'nationality', v_nat,
      'gender', v_gender,
      'url', v_rider_url
    ),
    'attribution', jsonb_build_object(
      'text', coalesce(v_partner."attributionText",
                       case v_lang when 'en' then 'In collaboration with' when 'it' then 'In collaborazione con'
                                   else 'Con la colaboración de' end),
      'name', 'Calendario Ciclismo',
      'logoUrl', 'https://calendariociclismo.app/embed/v1/logo-cc.svg',
      'url', v_rider_url
    ),
    'raceIds', to_jsonb(coalesce(v_all_race_ids, '{}'::text[])),
    'seasons', v_seasons
  );
end;
$$;

revoke all on function public.partner_key_rider_results(text, integer, text) from public, authenticated;
grant execute on function public.partner_key_rider_results(text, integer, text) to anon, cc_agent;

-- Actualizar partner_key_races para contemplar ediciones especiales del socio.
create or replace function public.partner_key_races(p_year integer, p_query text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_team_ids text[] := private.cc_partner_team_ids(v_partner."teamId");
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_gender text;
begin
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
               exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = any(v_team_ids)) as has_team,
               jsonb_build_object(
                 'raceId', r.id, 'slug', r.slug, 'name', r.name, 'format', r."raceFormat",
                 'startDate', r."startDate", 'endDate', r."endDate", 'uciCategory', r."uciCategory",
                 'countryCode', r."countryCode", 'gender', r.gender,
                 'hasResults', exists (select 1 from public.race_uci_stages s
                                       where s."raceId" = r.id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0),
                 'hasTeam', exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = any(v_team_ids)),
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
                   or extensions.unaccent(lower(coalesce(r."nameIt", ''))) like '%' || extensions.unaccent(lower(v_query)) || '%'
              else exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = any(v_team_ids))
                   or r."startDate"::date between v_today - 21 and v_today + 45
                   or r."endDate"::date between v_today - 21 and v_today + 45
            end)
        limit 400
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

-- Actualizar cc_embed_v1_by_embed: ediciones especiales del socio + jerseyUrl + isPartner.
create or replace function public.cc_embed_v1_by_embed(p_embed_id text, p_lang text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_embed private.partner_embeds;
  v_partner private.partners;
  v_team_ids text[];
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
  v_team_ids := private.cc_partner_team_ids(v_partner."teamId");
  select * into v_race from public.races where id = v_embed.config ->> 'raceId';
  v_lang := case when p_lang in ('es', 'en', 'it') then p_lang else v_partner."defaultLang" end;
  v_scope := v_embed.config ->> 'scope';
  v_day := v_embed.config ->> 'raceDayId';
  v_hide := coalesce((v_embed.config ->> 'hideNonFinishers')::boolean, false);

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
           (r."teamId" is not null and r."teamId" = any(v_team_ids)) as is_partner,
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
           coalesce(ts."jerseyUrl", t."jerseyUrl") as "jerseyUrl",
           coalesce(lg_exact."logoUrl", lg_parent."logoUrl") as "logoUrl"
    from public.teams t
    left join public.team_seasons ts on ts."teamId" = t.id and ts.year = v_race.year
    left join private.team_season_logos lg_exact on lg_exact."teamId" = t.id and lg_exact.year = v_race.year
    left join private.team_season_logos lg_parent on lg_parent."teamId" = t."parentTeamId" and lg_parent.year = v_race.year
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
                                 'isPartner', rp.is_partner,
                                 'isNationalSelection', tf."teamKind" = 'selection' and tf."selectionScope" = 'national',
                                 'countryCode', case when tf."teamKind" = 'selection' then coalesce(tf."selectionCode", tf."countryCode") end,
                                 'stripes', case
                                   when tf.a ~* '^#[0-9a-f]{6}$' and tf.b ~* '^#[0-9a-f]{6}$' and tf.c ~* '^#[0-9a-f]{6}$'
                                    and not (lower(tf.b) = '#ffffff' and lower(tf.a) in ('#000000', '#111111')
                                             and lower(tf.c) in ('#000000', '#111111'))
                                   then jsonb_build_array(lower(tf.a), lower(tf.b), lower(tf.c)) end,
                                 'jerseyUrl', tf."jerseyUrl",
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
    'partner', jsonb_build_object('tier', v_partner.tier, 'teamId', v_partner."teamId", 'teamIds', to_jsonb(v_team_ids)),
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
      'name', case when v_lang = 'es' then v_race.name
                      when v_lang = 'it' then coalesce(nullif(v_race."nameIt", ''), nullif(v_race."nameEn", ''), v_race.name)
                      else coalesce(nullif(v_race."nameEn", ''), v_race.name) end,
      'format', v_race."raceFormat", 'gender', v_race.gender, 'year', v_race.year,
      'uciCategory', v_race."uciCategory", 'countryCode', v_race."countryCode",
      'startDate', v_race."startDate", 'endDate', v_race."endDate", 'stageCount', v_stages,
      'day', case when v_rd.id is null then null else jsonb_build_object(
        'date', v_rd."dateKey",
        'start', case when v_lang = 'es' then v_rd."startLocation"
                         when v_lang = 'it' then coalesce(nullif(v_rd."startLocationIt", ''), nullif(v_rd."startLocationEn", ''), v_rd."startLocation")
                         else coalesce(nullif(v_rd."startLocationEn", ''), v_rd."startLocation") end,
        'finish', case when v_lang = 'es' then v_rd."finishLocation"
                          when v_lang = 'it' then coalesce(nullif(v_rd."finishLocationIt", ''), nullif(v_rd."finishLocationEn", ''), v_rd."finishLocation")
                          else coalesce(nullif(v_rd."finishLocationEn", ''), v_rd."finishLocation") end,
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

-- Destino de aviso de cambio y secreto en Vault para un socio externo.
insert into private.change_notice_endpoints (id, url, vault_secret_name, enabled, note)
values (
  'socio-wp-2',
  'https://example.invalid/wp-json/calendario-ciclismo/v1/aviso',
  'aviso_destino_socio_2',
  false,
  'Plugin de WordPress de socio externo (widgets de noticias y fichas de corredor). Activar al instalar el plugin y validar /aviso.'
)
on conflict (id) do nothing;

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'aviso_destino_socio_2',
  'Secreto del aviso de cambio al plugin de WordPress de socio externo (cabecera x-aviso-secreto); el plugin lo obtiene con partner_key_notice_secret()'
)
where not exists (select 1 from vault.secrets where name = 'aviso_destino_socio_2');

notify pgrst, 'reload schema';
