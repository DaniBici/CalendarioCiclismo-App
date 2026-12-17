-- Widgets de socios: aviso de cambio tras sustituir en remoto el logo o el nombre
-- del equipo de una temporada (private.team_season_logos, team_seasons).
--
-- El contrato lee logo y nombre en cada petición, pero la web del socio guarda su
-- copia del widget (hasta 24 h si la clasificación es oficial) y su caché de página
-- no se vacía hasta que la noticia se actualiza. Esta función marca para el aviso
-- de cambio (change_notice_mark) todas las carreras de esa temporada con un widget
-- de un socio de ese equipo: el siguiente tick envía el aviso y el plugin vacía la
-- copia y actualiza las noticias. Se llama a mano después del cambio, en el mismo
-- SQL; no hay disparador ni tarea nueva. Devuelve el número de carreras marcadas.
--
--   update private.team_season_logos set "logoUrl" = '…', "updatedAt" = now()
--    where "teamId" = '<teamId>' and year = 2027;
--   select private.partner_avisar_equipo('<teamId>', 2027);

create or replace function private.partner_avisar_equipo(p_team_id text, p_year integer)
returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_races text[];
begin
  select coalesce(array_agg(distinct r.id), '{}') into v_races
  from private.partner_embeds e
  join private.partners p on p.id = e."partnerId"
  join public.races r on r.id = e.config ->> 'raceId'
  where p."teamId" = p_team_id and r.year = p_year;
  perform private.change_notice_mark(v_races);
  return coalesce(array_length(v_races, 1), 0);
end;
$$;

revoke all on function private.partner_avisar_equipo(text, integer) from public, anon, authenticated;
grant execute on function private.partner_avisar_equipo(text, integer) to cc_agent;
