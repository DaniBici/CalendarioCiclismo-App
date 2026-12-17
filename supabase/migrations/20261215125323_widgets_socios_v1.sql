-- Widgets de resultados para webs de socios, v1 (docs/plans/widgets-externos.md).
--
-- Primer consumidor: plugin de WordPress de socios. Crea:
--   · private.partners: socios, con el hash de su clave para el plugin.
--   · private.team_season_logos: logo de un equipo por temporada. Solo lo
--     sirve el contrato y solo en las filas del equipo del socio, en lugar de
--     las tres franjas. Vive en private para que un logo bajo embargo no se lea
--     por la API pública; CC lo cambia en remoto con un UPDATE.
--   · private.partner_embeds: widgets guardados (cc_emb_…), uno por noticia.
--   · private.cc_embed_rows: resolución de corredor y equipo de cada fila, con
--     el orden de js/resultados-html.js (createResultsResolver, enrichRiders,
--     enrichOverrideTeams): equipo de la fila (panel) → dorsal en la startlist
--     → globalRiderId en la startlist → ficha (currentTeamId, solo en carreras
--     del año en curso en Europe/Madrid); en clasificaciones de equipos, teamId
--     de la fila o nombre con coincidencia exacta o inequívoca de dos o más
--     palabras.
--   · public.partner_key_races(p_year, p_query): carreras y etapas con
--     resultados para el selector del plugin.
--   · public.partner_key_create_embed(p_config): guarda un widget y devuelve
--     su id. Reutiliza el id si el socio ya tiene uno con la misma configuración.
--   · public.cc_embed_v1_by_embed(p_embed_id, p_lang): el contenido del widget
--     según el nivel del socio, con estado, refreshAfter y Cache-Control.
--
-- Las dos RPC por clave leen la clave de la cabecera x-cc-socio-clave (nunca de
-- la URL) y la comparan con el SHA-256 guardado. Se llaman por POST desde el
-- servidor de WordPress: la clave no llega al navegador.
--
-- «Ocultar abandonos» (hideNonFinishers, opt-in por widget) quita los códigos
-- de ABANDON_CODES de js/results/uci-irm.js: DNF, ABD, DNS, OTL y DSQ.
--
-- Alta de un socio (cc_agent): insert en private.partners con
-- "apiKeyHash" = encode(sha256(convert_to('<clave>', 'UTF8')), 'hex'). La clave
-- se entrega aparte y no se guarda en claro.

create table if not exists private.partners (
  id text primary key,
  name text not null,
  tier text not null check (tier in ('team', 'media', 'media_preferred')),
  "teamId" text references public.teams(id),
  "allowedDomains" text[] not null default '{}',
  "attributionText" text,
  "defaultLang" text not null default 'es' check ("defaultLang" in ('es', 'en', 'it')),
  "apiKeyHash" text unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  check (tier <> 'team' or "teamId" is not null)
);

create table if not exists private.team_season_logos (
  "teamId" text not null references public.teams(id) on delete cascade,
  year integer not null,
  "logoUrl" text not null check ("logoUrl" ~ '^https://'),
  "updatedAt" timestamptz not null default now(),
  primary key ("teamId", year)
);

create table if not exists private.partner_embeds (
  id text primary key check (id ~ '^cc_emb_[a-z0-9]{16,}$'),
  "partnerId" text not null references private.partners(id) on delete cascade,
  kind text not null default 'results' check (kind in ('results')),
  title text,
  config jsonb not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists partner_embeds_partner_idx on private.partner_embeds ("partnerId");

revoke all on private.partners, private.team_season_logos, private.partner_embeds from public, anon, authenticated;
grant select, insert, update on private.partners, private.team_season_logos to cc_agent;
grant select, insert, update, delete on private.partner_embeds to cc_agent;
grant delete on private.team_season_logos to cc_agent;

-- Nombre de equipo normalizado para casar nombres (normalizeTeamName de js/shared.js).
create or replace function private.cc_norm_team(p_name text) returns text
language sql stable set search_path = '' as $$
  select coalesce(string_agg(tok, ' ' order by ord), '')
  from regexp_split_to_table(
         btrim(regexp_replace(lower(extensions.unaccent(coalesce(p_name, ''))), '[^a-z0-9]+', ' ', 'g')),
         ' ') with ordinality as t(tok, ord)
  where tok <> '' and tok not in ('pro','procycling','cycling','team','teams','squad','uci','worldteam',
    'wt','women','womens','feminin','femenino','feminine','continental','development','presented','by',
    'the','de','la','el','of','and');
$$;

-- Socio de la clave de la cabecera x-cc-socio-clave; error si falta o no casa.
create or replace function private.cc_partner_from_key() returns private.partners
language plpgsql stable security definer set search_path = '' as $$
declare
  v_key text := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-cc-socio-clave';
  v_partner private.partners;
begin
  if v_key is null or length(v_key) < 24 then
    raise exception using errcode = '28000', message = 'Falta la clave de socio';
  end if;
  select * into v_partner from private.partners p
  where p."apiKeyHash" = encode(sha256(convert_to(v_key, 'UTF8')), 'hex');
  if not found then
    raise exception using errcode = '28000', message = 'Clave de socio no válida';
  end if;
  return v_partner;
end;
$$;

-- Filas de las clasificaciones p_stage_ids con corredor y equipo resueltos.
create or replace function private.cc_embed_rows(p_stage_ids text[])
returns table (
  "stageRef" text, "sortOrder" integer, rank integer, "rankText" text, bib text, irm text,
  "timeText" text, "gapText" text, points integer, "resultValue" text,
  "riderId" text, "riderName" text, nationality text,
  "teamId" text, "teamName" text, "isTeamRow" boolean
)
language sql stable set search_path = '' as $$
  with st as (
    select s.id, s."raceId", (s."classKind" = 'teams' or coalesce(s."isTeamEvent", false)) as is_team,
           ra.year = extract(year from (now() at time zone 'Europe/Madrid'))::int as cur_year
    from public.race_uci_stages s
    join public.races ra on ra.id = s."raceId"
    where s.id = any(p_stage_ids)
  ),
  res as (
    select r.*, st.is_team, st.cur_year,
           case when r.bib ~ '^\d+$' then r.bib::integer end as bib_int
    from public.race_uci_results r
    join st on st.id = r."stageRef"
  ),
  slt as (
    select t.*, private.cc_norm_team(t."teamName") as norm
    from public.startlist_teams t
    where t."raceId" in (select "raceId" from st)
  ),
  ind as (
    -- Clasificaciones individuales.
    select res.*, sl.id as sl_id, sl."firstName" as sl_first, sl."lastName" as sl_last,
           sl."countryCode" as sl_country, sl."globalRiderId" as sl_rider,
           sltm."teamId" as sl_team_id,
           case when sltm."teamId" is null
                 and lower(btrim(regexp_replace(replace(coalesce(sltm."teamName", ''), '-', ' '), '\s+', ' ', 'g')))
                     in ('individual', 'private member', 'sin equipo', 'un', 'un attached leinster')
                then null else sltm."teamName" end as sl_team_name
    from res
    left join lateral (
      select x.* from public.startlist_riders_resolved x
      where x."raceId" = res."raceId"
        and ((res.bib_int is not null and x.dorsal = res.bib_int)
             or (res."globalRiderId" is not null and x."globalRiderId" = res."globalRiderId"))
      order by (res.bib_int is not null and x.dorsal = res.bib_int) desc, x.id desc
      limit 1
    ) sl on not res.is_team
    left join slt sltm on sltm.id = sl."teamId"
    where not res.is_team
  ),
  ind_full as (
    select ind.*, rd."firstName" as rd_first, rd."lastName" as rd_last, rd.nationality as rd_nat,
           rd."currentTeamId" as rd_team
    from ind
    left join lateral (
      select m.id, m."firstName", m."lastName", m.nationality, m."currentTeamId" from public.riders_men m
      where m.id = ind."globalRiderId"
      union all
      select w.id, w."firstName", w."lastName", w.nationality, w."currentTeamId" from public.riders_women w
      where w.id = ind."globalRiderId"
      limit 1
    ) rd on ind.sl_id is null and ind."globalRiderId" is not null
  ),
  tm as (
    -- Clasificaciones de equipos: por teamId de la fila o por nombre.
    select res.*, coalesce(byid.id, byname.id) as slt_id,
           coalesce(byid."teamId", byname."teamId") as slt_team_id,
           coalesce(byid."teamName", byname."teamName") as slt_team_name
    from res
    left join lateral (
      select s.* from slt s where res."teamId" is not null and s."raceId" = res."raceId" and s."teamId" = res."teamId"
      order by s.id limit 1
    ) byid on true
    left join lateral (
      select c.* from (
        select s.*,
               (select count(distinct w) from unnest(string_to_array(s.norm, ' ')) w
                where w = any(string_to_array(private.cc_norm_team(res."riderDisplay"), ' '))) as score,
               s.norm = private.cc_norm_team(res."riderDisplay") as exact
        from slt s
        where s."raceId" = res."raceId" and byid.id is null and private.cc_norm_team(res."riderDisplay") <> ''
      ) c
      where c.exact
         or (c.score >= 2
             and not exists (select 1 from slt s2 where s2."raceId" = res."raceId" and s2.norm = private.cc_norm_team(res."riderDisplay"))
             and c.score = (select max((select count(distinct w) from unnest(string_to_array(s3.norm, ' ')) w
                                        where w = any(string_to_array(private.cc_norm_team(res."riderDisplay"), ' '))))
                            from slt s3 where s3."raceId" = res."raceId")
             and 1 = (select count(*) from slt s4 where s4."raceId" = res."raceId"
                      and (select count(distinct w) from unnest(string_to_array(s4.norm, ' ')) w
                           where w = any(string_to_array(private.cc_norm_team(res."riderDisplay"), ' '))) = c.score))
      order by c.exact desc, c.id
      limit 1
    ) byname on true
    where res.is_team
  )
  select i."stageRef", i."sortOrder", i.rank, i."rankText", i.bib, i.irm, i."timeText", i."gapText",
         i.points, i."resultValue",
         coalesce(i.sl_rider, i."globalRiderId"),
         coalesce(nullif(btrim(concat_ws(' ', i.sl_first, i.sl_last)), ''),
                  nullif(btrim(concat_ws(' ', i.rd_first, i.rd_last)), ''),
                  i."riderDisplay"),
         coalesce(nullif(i.sl_country, ''), nullif(i.rd_nat, '')),
         coalesce(i."teamId", i.sl_team_id, case when i.sl_id is null and i.cur_year then i.rd_team end),
         case when i."teamId" is null and i.sl_team_id is null then i.sl_team_name end,
         false
  from ind_full i
  union all
  select t."stageRef", t."sortOrder", t.rank, t."rankText", t.bib, t.irm, t."timeText", t."gapText",
         t.points, t."resultValue", null, null, null,
         coalesce(t."teamId", t.slt_team_id),
         coalesce(t.slt_team_name, t."riderDisplay"),
         true
  from tm t;
$$;

-- Etiquetas de clasificación por defecto (CLASS_LABELS de js/services/race-presentation.js), con italiano.
create or replace function private.cc_embed_class_label(p_kind text, p_lang text) returns text
language sql immutable set search_path = '' as $$
  select case p_lang
    when 'en' then case p_kind when 'race' then 'Result' when 'stage' then 'Stage' when 'gc' then 'GC'
      when 'points' then 'Points' when 'kom' then 'KOM' when 'youth' then 'Youth' when 'teams' then 'Teams' end
    when 'it' then case p_kind when 'race' then 'Ordine d''arrivo' when 'stage' then 'Tappa' when 'gc' then 'Classifica generale'
      when 'points' then 'Punti' when 'kom' then 'Montagna' when 'youth' then 'Giovani' when 'teams' then 'Squadre' end
    else case p_kind when 'race' then 'Clasificación' when 'stage' then 'Etapa' when 'gc' then 'General'
      when 'points' then 'Puntos' when 'kom' then 'Montaña' when 'youth' then 'Jóvenes' when 'teams' then 'Equipos' end
  end;
$$;

-- Etapas de una carrera con clasificaciones publicadas: clave (raceDayId o
-- 'final'), número, sufijo de semietapa (A/B) y fecha.
create or replace function private.cc_embed_race_stages(p_race_id text)
returns table ("raceDayId" text, "stageNumber" integer, suffix text, date text, final boolean)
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
    select distinct s."raceDayId", (s."raceDayId" is null and s."stageNumber" is null) as final
    from public.race_uci_stages s
    where s."raceId" = p_race_id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0
  )
  select p."raceDayId", d."stageNumber", coalesce(d.suffix, ''), d."dateKey", p.final
  from pub p left join days d on d.id = p."raceDayId"
  where p.final or d.id is not null
  order by p.final, d."stageNumber", d.suffix;
$$;

revoke all on function private.cc_norm_team(text), private.cc_partner_from_key(), private.cc_embed_rows(text[]),
  private.cc_embed_class_label(text, text), private.cc_embed_race_stages(text) from public, anon, authenticated;
grant execute on function private.cc_embed_class_label(text, text), private.cc_embed_race_stages(text) to cc_agent;

-- Selector del plugin: carreras del año con resultados (primero las del equipo
-- del socio) y sus etapas. p_query filtra por nombre; sin él, las del equipo y
-- las de los últimos 21 días.
create or replace function public.partner_key_races(p_year integer, p_query text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
begin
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
                 'countryCode', r."countryCode",
                 'hasTeam', exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = v_partner."teamId"),
                 'stages', coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'key', coalesce(s."raceDayId", 'final'), 'stageNumber', s."stageNumber",
                            'suffix', s.suffix, 'date', s.date, 'final', s.final))
                   from private.cc_embed_race_stages(r.id) s
                 ), '[]'::jsonb)
               ) as obj
        from public.races r
        where r.year = p_year
          and not coalesce(r."isCancelled", false)
          and exists (select 1 from public.race_uci_stages s
                      where s."raceId" = r.id and s."keepForWeb" and coalesce(s."rowCount", 0) > 0)
          and (
            case when v_query is not null
              then extensions.unaccent(lower(r.name)) like '%' || extensions.unaccent(lower(v_query)) || '%'
                   or extensions.unaccent(lower(coalesce(r."nameEn", ''))) like '%' || extensions.unaccent(lower(v_query)) || '%'
              else exists (select 1 from public.startlist_teams t where t."raceId" = r.id and t."teamId" = v_partner."teamId")
                   or r."endDate"::date >= (now() at time zone 'Europe/Madrid')::date - 21
            end)
        limit 400
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

-- Guarda un widget de resultados. p_config: {raceId, scope: 'stage'|'final'|'race',
-- raceDayId (solo stage), hideNonFinishers, title}. Devuelve {embedId}.
create or replace function public.partner_key_create_embed(p_config jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_race public.races;
  v_scope text := p_config ->> 'scope';
  v_day text := nullif(p_config ->> 'raceDayId', '');
  v_config jsonb;
  v_id text;
begin
  select * into v_race from public.races where id = p_config ->> 'raceId';
  if not found then
    raise exception using errcode = '22023', message = 'Carrera desconocida';
  end if;
  if v_race."raceFormat" = 'one_day' then
    v_scope := 'race'; v_day := null;
  elsif v_scope = 'final' then
    v_day := null;
  elsif v_scope = 'stage' then
    if v_day is null or not exists (select 1 from public.race_days d where d.id = v_day and d."raceId" = v_race.id) then
      raise exception using errcode = '22023', message = 'Etapa desconocida';
    end if;
  else
    raise exception using errcode = '22023', message = 'Alcance no válido';
  end if;
  v_config := jsonb_build_object('raceId', v_race.id, 'scope', v_scope, 'raceDayId', v_day,
                                 'hideNonFinishers', coalesce((p_config ->> 'hideNonFinishers')::boolean, false));
  select e.id into v_id from private.partner_embeds e
  where e."partnerId" = v_partner.id and e.kind = 'results' and e.config = v_config
  order by e."createdAt" limit 1;
  if v_id is null then
    v_id := 'cc_emb_' || left(replace(gen_random_uuid()::text, '-', ''), 20);
    insert into private.partner_embeds (id, "partnerId", kind, title, config)
    values (v_id, v_partner.id, 'results', left(nullif(p_config ->> 'title', ''), 200), v_config);
  end if;
  return jsonb_build_object('embedId', v_id, 'config', v_config);
end;
$$;

-- Contenido de un widget de resultados de socio (contrato v1).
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
    from private.cc_embed_race_stages(v_race.id) s where s."raceDayId" = v_day;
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

  with st as (
    select s.*,
           case when v_scope = 'race' and s."classKind" in ('gc', 'stage') then 'race' else s."classKind" end as kind,
           coalesce(rc.position, array_position(array['race','stage','gc','points','kom','youth','teams'],
                    case when v_scope = 'race' and s."classKind" in ('gc', 'stage') then 'race' else s."classKind" end) + 10) as pos,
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
      'scope', jsonb_build_object('kind', v_scope, 'raceDayId', v_day, 'stageNumber', v_stage_number,
                                  'suffix', nullif(v_suffix, ''), 'date', v_date),
      'url', v_race_url,
      'classifications', coalesce(v_classes, '[]'::jsonb))
  );
end;
$$;

revoke all on function public.partner_key_races(integer, text), public.partner_key_create_embed(jsonb),
  public.cc_embed_v1_by_embed(text, text) from public, authenticated;
grant execute on function public.partner_key_races(integer, text), public.partner_key_create_embed(jsonb),
  public.cc_embed_v1_by_embed(text, text) to anon, cc_agent;

notify pgrst, 'reload schema';
