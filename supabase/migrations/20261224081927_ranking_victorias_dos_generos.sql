-- El ránking de victorias de los dos géneros en una sola lectura (sin
-- p_gender), la que hace el publicador de la web: contar las victorias de una
-- temporada es lo caro.
drop function public.season_win_ranking(integer, text);
create function public.season_win_ranking(p_season integer, p_gender text default null)
returns table (gender text, entity text, id text, "firstName" text, "lastName" text, "teamId" text, "teamName" text, "countryCode" text, wins jsonb)
language sql
stable
set search_path to ''
as $function$
  with victorias as (
    select g.gender, w.kind, w."riderId", w."teamId", w."winDate", coalesce(w."uciCategory", '') as categoria,
           w."riderFirstName", w."riderLastName"
    from public.season_wins(p_season) w
    cross join lateral (select case when w.gender in ('male', 'female') then w.gender else w."riderGender" end as gender) g
    where g.gender is not null and (p_gender is null or g.gender = p_gender)
  ),
  sumas as (
    select v.gender, v.entity, v.id, v.categoria,
           jsonb_build_array(count(*) filter (where v.kind = 'gc'), count(*) filter (where v.kind = 'stage'),
             count(*) filter (where v.kind = 'one_day')) as n
    from (
      select v.gender, 'rider' as entity, v."riderId" as id, v.categoria, v.kind from victorias v where v."riderId" is not null
      union all
      select v.gender, 'team', v."teamId", v.categoria, v.kind from victorias v where v."teamId" is not null
    ) v
    group by 1, 2, 3, 4
  ),
  filas as (
    select s.gender, s.entity, s.id, jsonb_object_agg(s.categoria, s.n) as wins from sumas s group by 1, 2, 3
  ),
  corredores as (
    select distinct on (v.gender, v."riderId") v.gender, v."riderId", v."riderFirstName", v."riderLastName", v."teamId"
    from victorias v where v."riderId" is not null
    order by v.gender, v."riderId", (v."teamId" is null), v."winDate" desc
  ),
  con_equipo as (
    select f.gender, f.entity, f.id, c."riderFirstName", c."riderLastName", f.wins,
           case when f.entity = 'team' then f.id else coalesce(af."teamId", c."teamId") end as "teamId"
    from filas f
    left join corredores c on f.entity = 'rider' and c.gender = f.gender and c."riderId" = f.id
    left join lateral (
      select a."teamId" from public.rider_team_affiliations a
      where f.entity = 'rider' and a."riderId" = f.id and a."riderGender" = f.gender
        and a.year = p_season and a."affiliationType" = 'regular'
      order by a."dateFrom" desc nulls last limit 1) af on true
  )
  select e.gender, e.entity, e.id, e."riderFirstName", e."riderLastName", e."teamId", coalesce(ts.name, t.name),
         case when e.entity = 'team' then t."countryCode" else coalesce(m.nationality, w.nationality) end, e.wins
  from con_equipo e
  left join public.teams t on t.id = e."teamId"
  left join public.team_seasons ts on ts."teamId" = e."teamId" and ts.year = p_season
  left join public.riders_men m on e.entity = 'rider' and e.gender = 'male' and m.id = e.id
  left join public.riders_women w on e.entity = 'rider' and e.gender = 'female' and w.id = e.id
  order by e.gender, e.entity, e.id
$function$;
revoke all on function public.season_win_ranking(integer, text) from public;
grant execute on function public.season_win_ranking(integer, text) to anon, authenticated, cc_agent, cc_publicador;
