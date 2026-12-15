-- Retira de la API las RPC de push que las apps dejaron de llamar hace más
-- de un mes (corte 2026-11-09). La evidencia está en
-- docs/informes/seguridad-grants-20261209.md.
--
-- Se eliminan set_push_subscription_with_categories, set_push_subscription_full
-- y las dos firmas de set_push_subscription_v2. Nadie en el código actual las
-- llama, y v4 no depende de ellas.
--
-- set_push_subscription_v3 no se elimina: set_push_subscription_v4 la llama.
-- Se le quita EXECUTE a anon, authenticated y PUBLIC. El dueño (postgres)
-- sigue pudiendo ejecutarla, que es como la invoca v4.
--
-- cc_check_request deja de exceptuar las rutas retiradas. v4 sigue exceptuada.
-- delete_push_subscription no cambia.
--
-- Idempotente. La marcha atrás está en retire_legacy_push_rpcs.down.sql.

drop function if exists public.set_push_subscription_with_categories(text, text, boolean, text, text[]);
drop function if exists public.set_push_subscription_full(text, text, boolean, text, text[], text[], text[]);
drop function if exists public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[]);
drop function if exists public.set_push_subscription_v2(text, text, boolean, text, text, text[], text[], text[], text[]);

revoke all on function public.set_push_subscription_v3(text, text, boolean, text, text, text, text[], text[], text[], text[])
  from public, anon, authenticated;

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
  if v_path = 'rpc/set_push_subscription_v4' then return; end if;
  raise exception using errcode = '42501', message = 'La operación requiere permisos de administración';
end;
$$;

notify pgrst, 'reload schema';

do $$
begin
  if to_regprocedure('public.set_push_subscription_with_categories(text,text,boolean,text,text[])') is not null
     or to_regprocedure('public.set_push_subscription_full(text,text,boolean,text,text[],text[],text[])') is not null
     or to_regprocedure('public.set_push_subscription_v2(text,text,boolean,text,text,text[],text[],text[])') is not null
     or to_regprocedure('public.set_push_subscription_v2(text,text,boolean,text,text,text[],text[],text[],text[])') is not null
     or has_function_privilege('anon', 'public.set_push_subscription_v3(text,text,boolean,text,text,text,text[],text[],text[],text[])', 'execute')
  then
    raise exception 'sigue expuesta una RPC de push retirada';
  end if;

  if not has_function_privilege('anon', 'public.set_push_subscription_v4(text,text,boolean,text,text,text,text[],text[],text[],text[],text[])', 'execute')
     or not has_function_privilege('anon', 'public.delete_push_subscription(text)', 'execute')
     or not has_function_privilege('postgres', 'public.set_push_subscription_v3(text,text,boolean,text,text,text,text[],text[],text[],text[])', 'execute')
  then
    raise exception 'esta migración ha retirado una RPC que las apps publicadas siguen usando';
  end if;
end $$;
