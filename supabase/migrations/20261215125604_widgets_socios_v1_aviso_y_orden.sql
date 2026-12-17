-- Widgets de socios v1: aviso de cambio a la web del socio y orden de las
-- clasificaciones (corrige 20261215125323_widgets_socios_v1).
--
-- Aviso de cambio (docs/runbooks/aviso-cambio-webs-externas.md): cada socio con
-- plugin tiene un destino en private.change_notice_endpoints. La base genera el
-- secreto en Vault (este texto no lo contiene) y el plugin lo obtiene con
-- partner_key_notice_secret(), autenticado con la clave de socio: la agencia
-- solo configura una clave. partner_key_create_embed añade la carrera de cada
-- widget nuevo a private.change_notice_races. El plugin, al recibir el aviso,
-- vacía su copia del widget y actualiza las entradas que lo contienen, lo que
-- vacía la caché de página del alojamiento. El destino queda desactivado
-- hasta instalar el plugin en la web del socio.
--
-- Orden: la clasificación de la etapa (o la de la carrera de un día) va
-- siempre primera; el resto, por race_classifications.position.

alter table private.partners
  add column if not exists "noticeEndpointId" text references private.change_notice_endpoints(id);

alter table private.partners enable row level security;
alter table private.team_season_logos enable row level security;
alter table private.partner_embeds enable row level security;

insert into private.change_notice_endpoints (id, url, vault_secret_name, enabled, note)
values ('socio-wp', 'https://example.invalid/wp-json/calendario-ciclismo/v1/aviso',
        'aviso_destino_socio', false,
        'Plugin de WordPress de socio externo (widgets de resultados). Activar al instalar el plugin.')
on conflict (id) do nothing;

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'aviso_destino_socio',
  'Secreto del aviso de cambio al plugin de WordPress de socio externo (cabecera x-aviso-secreto); el plugin lo obtiene con partner_key_notice_secret()'
)
where not exists (select 1 from vault.secrets where name = 'aviso_destino_socio');

update private.partners set "noticeEndpointId" = 'socio-wp', "updatedAt" = now()
where id = 'socio-ejemplo' and "noticeEndpointId" is null;

-- Las carreras de los widgets ya creados entran en la lista vigilada.
insert into private.change_notice_races (endpoint_id, race_id, note)
select distinct p."noticeEndpointId", e.config ->> 'raceId', 'Widget ' || p.id
from private.partner_embeds e
join private.partners p on p.id = e."partnerId"
where p."noticeEndpointId" is not null
on conflict do nothing;

-- Secreto del aviso de cambio del socio de la clave.
create or replace function public.partner_key_notice_secret()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner private.partners := private.cc_partner_from_key();
  v_secret text;
begin
  select s.decrypted_secret into v_secret
  from private.change_notice_endpoints e
  join vault.decrypted_secrets s on s.name = e.vault_secret_name
  where e.id = v_partner."noticeEndpointId";
  return jsonb_build_object('endpointId', v_partner."noticeEndpointId", 'secret', v_secret);
end;
$$;

revoke all on function public.partner_key_notice_secret() from public, authenticated;
grant execute on function public.partner_key_notice_secret() to anon;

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
  -- La carrera pasa a la lista vigilada del aviso de cambio del socio.
  if v_partner."noticeEndpointId" is not null then
    insert into private.change_notice_races (endpoint_id, race_id, note)
    values (v_partner."noticeEndpointId", v_race.id, 'Widget ' || v_partner.id)
    on conflict do nothing;
  end if;
  return jsonb_build_object('embedId', v_id, 'config', v_config);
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

notify pgrst, 'reload schema';
