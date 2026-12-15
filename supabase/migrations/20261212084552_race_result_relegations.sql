-- Relegaciones de los comisarios (sprint irregular): anotación manual del puesto
-- con el que el corredor cruzó la meta. El puesto final lo da la clasificación
-- (race_uci_results); esta tabla no la modifica. Se identifica por carrera,
-- etapa (NULL en una clásica) y clasificación, una clave que sobrevive a que el
-- fetcher o el panel borren e inserten las filas y a que la provisional se
-- sustituya por la oficial. Estudio: docs/plans/relegaciones-clasificaciones.md.

create table public.race_result_relegations (
  id uuid primary key default gen_random_uuid(),
  "raceId" text not null references public.races(id) on delete cascade,
  "stageNumber" smallint,
  "classKind" text not null,
  "globalRiderId" text not null,
  bib text,
  "fromRank" smallint not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),

  constraint race_result_relegations_from_rank_check check ("fromRank" >= 1),
  constraint race_result_relegations_stage_number_check
    check ("stageNumber" is null or "stageNumber" >= 0),
  constraint race_result_relegations_class_kind_check
    check ("classKind" in ('stage', 'gc')),
  constraint race_result_relegations_unique
    unique nulls not distinct ("raceId", "stageNumber", "classKind", "globalRiderId")
);

create index race_result_relegations_race_idx
  on public.race_result_relegations ("raceId");

comment on table public.race_result_relegations is
  'Relegaciones del jurado: el corredor cruzó la meta en "fromRank" y la clasificación oficial lo sitúa más atrás. Los clientes la pintan solo si el puesto actual del corredor en esa clasificación es mayor que "fromRank".';
comment on column public.race_result_relegations."stageNumber" is
  'Etapa de la clasificación; NULL en una clásica.';
comment on column public.race_result_relegations."classKind" is
  'Clasificación: stage en una etapa de una vuelta, gc en el resultado de una clásica.';
comment on column public.race_result_relegations."fromRank" is
  'Puesto con el que el corredor cruzó la meta, antes de la relegación.';
comment on column public.race_result_relegations.bib is
  'Dorsal al guardar; respaldo para localizar la fila cuando falta globalRiderId.';

alter table public.race_result_relegations enable row level security;

create policy "Las relegaciones son de lectura pública"
  on public.race_result_relegations for select to anon, authenticated using (true);

create policy "cc_agent gestiona las relegaciones"
  on public.race_result_relegations for all to cc_agent using (true) with check (true);

grant select on table public.race_result_relegations
  to anon, authenticated, cc_publicador, cc_results_worker;
grant select, insert, update, delete on table public.race_result_relegations
  to cc_agent, service_role;

-- Panel: guarda o corrige una relegación. Devuelve el puesto actual del corredor
-- en la clasificación para que el panel avise si la fuente aún no la ha aplicado.
create function public.admin_save_race_result_relegation(
  p_race_id text,
  p_rider_id text,
  p_from_rank integer,
  p_stage_number integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_race public.races%rowtype;
  v_kind text;
  v_stage public.race_uci_stages%rowtype;
  v_bib text;
  v_rank integer;
  v_id uuid;
begin
  perform private.assert_startlist_import_admin();

  select * into v_race from public.races where id = p_race_id;
  if not found then
    raise exception 'Carrera no encontrada' using errcode = 'P0002';
  end if;
  if p_from_rank is null or p_from_rank < 1 then
    raise exception 'Indica el puesto con el que cruzó la meta' using errcode = '22023';
  end if;

  if v_race."raceFormat" = 'one_day' then
    if p_stage_number is not null then
      raise exception 'Una clásica no lleva número de etapa' using errcode = '22023';
    end if;
    v_kind := 'gc';
  else
    if p_stage_number is null then
      raise exception 'Indica la etapa' using errcode = '22023';
    end if;
    v_kind := 'stage';
  end if;

  select * into v_stage
  from public.race_uci_stages st
  where st."raceId" = p_race_id and st."classKind" = v_kind and st."keepForWeb"
    and st."stageNumber" is not distinct from p_stage_number
  order by (st."publicationStatus" = 'official') desc, st."updatedAt" desc nulls last
  limit 1;
  if not found then
    raise exception 'No hay clasificación cargada para esa etapa o clásica' using errcode = 'P0002';
  end if;

  select rr.bib, rr.rank into v_bib, v_rank
  from public.race_uci_results rr
  where rr."stageRef" = v_stage.id and rr."globalRiderId" = p_rider_id
  limit 1;
  if not found then
    raise exception 'El corredor no figura en la clasificación' using errcode = '22023';
  end if;

  insert into public.race_result_relegations (
    "raceId", "stageNumber", "classKind", "globalRiderId", bib, "fromRank"
  ) values (
    p_race_id, p_stage_number, v_kind, p_rider_id, v_bib, p_from_rank
  )
  on conflict on constraint race_result_relegations_unique do update set
    bib = excluded.bib,
    "fromRank" = excluded."fromRank",
    "updatedAt" = now()
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'classKind', v_kind,
    'currentRank', v_rank,
    'applied', v_rank is not null and v_rank > p_from_rank
  );
end;
$$;

create function public.admin_delete_race_result_relegation(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_startlist_import_admin();
  delete from public.race_result_relegations where id = p_id;
  if not found then
    raise exception 'Relegación no encontrada' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', p_id);
end;
$$;

revoke all on function public.admin_save_race_result_relegation(text, text, integer, integer) from public, anon;
revoke all on function public.admin_delete_race_result_relegation(uuid) from public, anon;
grant execute on function public.admin_save_race_result_relegation(text, text, integer, integer)
  to authenticated, service_role;
grant execute on function public.admin_delete_race_result_relegation(uuid)
  to authenticated, service_role;
