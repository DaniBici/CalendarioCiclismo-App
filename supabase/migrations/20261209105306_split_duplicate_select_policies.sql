-- Separa las políticas FOR ALL de administración en INSERT, UPDATE y DELETE.
-- cx_race_featured_admin y race_day_videos_admin cubren también SELECT para
-- authenticated, y conviven con la política de lectura. El advisor lo marca
-- como dos políticas permisivas de SELECT. El resultado no cambia: la lectura
-- sigue siendo la política *_read (USING true) para anon y authenticated, y
-- la escritura sigue exigiendo private.is_admin().
--
-- Idempotente. La marcha atrás está en split_duplicate_select_policies.down.sql.

drop policy if exists cx_race_featured_admin on public.cx_race_featured;
drop policy if exists cx_race_featured_write_ins on public.cx_race_featured;
drop policy if exists cx_race_featured_write_upd on public.cx_race_featured;
drop policy if exists cx_race_featured_write_del on public.cx_race_featured;

create policy cx_race_featured_write_ins
  on public.cx_race_featured
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy cx_race_featured_write_upd
  on public.cx_race_featured
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy cx_race_featured_write_del
  on public.cx_race_featured
  for delete
  to authenticated
  using ((select private.is_admin()));

drop policy if exists race_day_videos_admin on public.race_day_videos;
drop policy if exists race_day_videos_write_ins on public.race_day_videos;
drop policy if exists race_day_videos_write_upd on public.race_day_videos;
drop policy if exists race_day_videos_write_del on public.race_day_videos;

create policy race_day_videos_write_ins
  on public.race_day_videos
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy race_day_videos_write_upd
  on public.race_day_videos
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy race_day_videos_write_del
  on public.race_day_videos
  for delete
  to authenticated
  using ((select private.is_admin()));

notify pgrst, 'reload schema';

do $$
begin
  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename in ('cx_race_featured', 'race_day_videos')
      and policyname in ('cx_race_featured_admin', 'race_day_videos_admin')
  ) then
    raise exception 'siguen existiendo las políticas FOR ALL';
  end if;

  if (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename = 'cx_race_featured'
      and cmd = 'SELECT'
      and 'authenticated' = any (roles)
  ) <> 1
  or (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename = 'race_day_videos'
      and cmd = 'SELECT'
      and 'authenticated' = any (roles)
  ) <> 1
  then
    raise exception 'la lectura de authenticated no queda en una sola política';
  end if;
end $$;
