-- El panel privado de ADescenso llama como usuario autenticado (no admin) a
-- RPC de solo lectura. cc_check_request bloquea por defecto cualquier POST de
-- un usuario autenticado que no sea admin; se exceptúan solo estas rutas de
-- lectura, ya públicas para anon en las páginas de ránkings.

create or replace function public.cc_check_request() returns void
language plpgsql set search_path = '' as $$
declare
  v_claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  v_role text := coalesce(v_claims ->> 'role', '');
  v_method text := upper(coalesce(current_setting('request.method', true), ''));
  v_path text := ltrim(split_part(coalesce(current_setting('request.path', true), ''), '?', 1), '/');
begin
  if v_role <> 'authenticated' then return; end if;
  if (select private.is_admin()) then return; end if;
  if v_method not in ('POST', 'PUT', 'PATCH', 'DELETE') then return; end if;
  if v_path in (
    'rpc/set_push_subscription_v4',
    'rpc/season_win_ranking',
    'rpc/adescenso_team_points',
    'rpc/adescenso_points_dates',
    'rpc/adescenso_rider_season_ranking'
  ) then return; end if;
  raise exception using errcode = '42501', message = 'La operación requiere permisos de administración';
end;
$$;

notify pgrst, 'reload schema';
