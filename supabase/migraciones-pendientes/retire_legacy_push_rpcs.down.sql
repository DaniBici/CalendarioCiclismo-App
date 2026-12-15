-- Marcha atrás de retire_legacy_push_rpcs.sql.
-- Recrea las cuatro funciones con el cuerpo y los GRANT de producción
-- (2026-12-09): solo anon, no authenticated. Devuelve EXECUTE de v3 a anon
-- y restaura la lista de cc_check_request.
-- No registrar este archivo como migración.

create or replace function public.set_push_subscription_with_categories(p_token text, p_platform text, p_is_active boolean, p_region text, p_categories text[])
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id  text;
  v_cat text;
begin
  insert into push_subscriptions ("deviceToken", platform, "isActive", region, "updatedAt")
  values (p_token, p_platform, p_is_active, p_region, now())
  on conflict ("deviceToken") do update
    set platform   = excluded.platform,
        "isActive" = excluded."isActive",
        region     = excluded.region,
        "updatedAt" = now()
  returning id into v_id;

  delete from push_subscription_categories
  where "subscriptionId" = v_id;

  if p_categories is not null and array_length(p_categories, 1) > 0 then
    foreach v_cat in array p_categories loop
      insert into push_subscription_categories ("subscriptionId", category)
      values (v_id, v_cat)
      on conflict ("subscriptionId", category) do nothing;
    end loop;
  end if;

  return v_id;
end;
$function$;

create or replace function public.set_push_subscription_full(p_token text, p_platform text, p_is_active boolean, p_region text, p_categories text[], p_followed_races text[], p_race_filters text[])
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id     text;
  v_cat    text;
  v_race   text;
  v_filter text;
begin
  insert into push_subscriptions ("deviceToken", platform, "isActive", region, "updatedAt")
  values (p_token, p_platform, p_is_active, p_region, now())
  on conflict ("deviceToken") do update
    set platform    = excluded.platform,
        "isActive"  = excluded."isActive",
        region      = excluded.region,
        "updatedAt" = now()
  returning id into v_id;

  delete from push_subscription_categories where "subscriptionId" = v_id;
  foreach v_cat in array coalesce(p_categories, array[]::text[]) loop
    insert into push_subscription_categories ("subscriptionId", category)
    values (v_id, v_cat)
    on conflict ("subscriptionId", category) do nothing;
  end loop;

  delete from push_race_subscriptions where "subscriptionId" = v_id;
  foreach v_race in array coalesce(p_followed_races, array[]::text[]) loop
    insert into push_race_subscriptions ("subscriptionId", "raceId")
    values (v_id, v_race)
    on conflict ("subscriptionId", "raceId") do nothing;
  end loop;

  delete from push_race_filters where "subscriptionId" = v_id;
  foreach v_filter in array coalesce(p_race_filters, array[]::text[]) loop
    insert into push_race_filters ("subscriptionId", "filterKey")
    values (v_id, v_filter)
    on conflict ("subscriptionId", "filterKey") do nothing;
  end loop;

  return v_id;
end;
$function$;

create or replace function public.set_push_subscription_v2(p_token text, p_platform text, p_is_active boolean, p_region text, p_country_group text, p_categories text[], p_followed_races text[], p_race_filters text[])
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id     text;
  v_cat    text;
  v_race   text;
  v_filter text;
begin
  insert into push_subscriptions ("deviceToken", platform, "isActive", region, "countryGroup", "updatedAt")
  values (p_token, p_platform, p_is_active, p_region, p_country_group, now())
  on conflict ("deviceToken") do update
    set platform       = excluded.platform,
        "isActive"     = excluded."isActive",
        region         = excluded.region,
        "countryGroup" = excluded."countryGroup",
        "updatedAt"    = now()
  returning id into v_id;

  delete from push_subscription_categories where "subscriptionId" = v_id;
  foreach v_cat in array coalesce(p_categories, array[]::text[]) loop
    insert into push_subscription_categories ("subscriptionId", category)
    values (v_id, v_cat)
    on conflict ("subscriptionId", category) do nothing;
  end loop;

  delete from push_race_subscriptions where "subscriptionId" = v_id;
  foreach v_race in array coalesce(p_followed_races, array[]::text[]) loop
    insert into push_race_subscriptions ("subscriptionId", "raceId")
    values (v_id, v_race)
    on conflict ("subscriptionId", "raceId") do nothing;
  end loop;

  delete from push_race_filters where "subscriptionId" = v_id;
  foreach v_filter in array coalesce(p_race_filters, array[]::text[]) loop
    insert into push_race_filters ("subscriptionId", "filterKey")
    values (v_id, v_filter)
    on conflict ("subscriptionId", "filterKey") do nothing;
  end loop;

  return v_id;
end;
$function$;

create or replace function public.set_push_subscription_v2(p_token text, p_platform text, p_is_active boolean, p_region text, p_country_group text, p_categories text[], p_followed_races text[], p_race_filters text[], p_followed_stages text[] default '{}'::text[])
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id     text;
  v_cat    text;
  v_race   text;
  v_filter text;
  v_stage  text;
begin
  insert into push_subscriptions ("deviceToken", platform, "isActive", region, "countryGroup", "updatedAt")
  values (p_token, p_platform, p_is_active, p_region, p_country_group, now())
  on conflict ("deviceToken") do update
    set platform       = excluded.platform,
        "isActive"     = excluded."isActive",
        region         = excluded.region,
        "countryGroup" = excluded."countryGroup",
        "updatedAt"    = now()
  returning id into v_id;

  delete from push_subscription_categories where "subscriptionId" = v_id;
  foreach v_cat in array coalesce(p_categories, array[]::text[]) loop
    insert into push_subscription_categories ("subscriptionId", category)
    values (v_id, v_cat)
    on conflict ("subscriptionId", category) do nothing;
  end loop;

  delete from push_race_subscriptions where "subscriptionId" = v_id;
  foreach v_race in array coalesce(p_followed_races, array[]::text[]) loop
    insert into push_race_subscriptions ("subscriptionId", "raceId")
    values (v_id, v_race)
    on conflict ("subscriptionId", "raceId") do nothing;
  end loop;

  delete from push_race_filters where "subscriptionId" = v_id;
  foreach v_filter in array coalesce(p_race_filters, array[]::text[]) loop
    insert into push_race_filters ("subscriptionId", "filterKey")
    values (v_id, v_filter)
    on conflict ("subscriptionId", "filterKey") do nothing;
  end loop;

  delete from push_stage_subscriptions where "subscriptionId" = v_id;
  foreach v_stage in array coalesce(p_followed_stages, array[]::text[]) loop
    insert into push_stage_subscriptions ("subscriptionId", "raceDayId")
    values (v_id, v_stage)
    on conflict ("subscriptionId", "raceDayId") do nothing;
  end loop;

  return v_id;
end;
$function$;

revoke all on function public.set_push_subscription_with_categories(text, text, boolean, text, text[]) from public, anon, authenticated;
revoke all on function public.set_push_subscription_full(text, text, boolean, text, text[], text[], text[]) from public, anon, authenticated;
revoke all on function public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[]) from public, anon, authenticated;
revoke all on function public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[], text[]) from public, anon, authenticated;

grant execute on function public.set_push_subscription_with_categories(text, text, boolean, text, text[]) to anon;
grant execute on function public.set_push_subscription_full(text, text, boolean, text, text[], text[], text[]) to anon;
grant execute on function public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[]) to anon;
grant execute on function public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[], text[]) to anon;
grant execute on function public.set_push_subscription_v3(text, text, boolean, text, text, text, text[], text[], text[], text[]) to anon;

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
  if v_path = any(array['rpc/set_push_subscription_full','rpc/set_push_subscription_v2',
    'rpc/set_push_subscription_v3','rpc/set_push_subscription_with_categories','rpc/set_push_subscription_v4']) then return; end if;
  raise exception using errcode = '42501', message = 'La operación requiere permisos de administración';
end;
$$;

notify pgrst, 'reload schema';
