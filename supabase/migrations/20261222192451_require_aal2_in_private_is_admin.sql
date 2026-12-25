CREATE OR REPLACE FUNCTION private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (
    exists (
      select 1
      from private.admin_users
      where user_id = (select auth.uid())
    )
    and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
  )
  or session_user = 'cc_agent'
  or coalesce(current_setting('role', true), '') = 'cc_agent';
$function$;

comment on function private.is_admin() is
  'Comprueba si la sesión actual corresponde a un administrador autenticado con segundo factor (aal2) o al rol acotado cc_agent.';
