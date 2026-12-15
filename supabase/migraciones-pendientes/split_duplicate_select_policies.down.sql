-- Marcha atrás de split_duplicate_select_policies.sql.
-- Restaura la política FOR ALL de administración y retira las de escritura.
-- No registrar este archivo como migración.

drop policy if exists cx_race_featured_write_ins on public.cx_race_featured;
drop policy if exists cx_race_featured_write_upd on public.cx_race_featured;
drop policy if exists cx_race_featured_write_del on public.cx_race_featured;
drop policy if exists cx_race_featured_admin on public.cx_race_featured;

create policy cx_race_featured_admin
  on public.cx_race_featured
  for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists race_day_videos_write_ins on public.race_day_videos;
drop policy if exists race_day_videos_write_upd on public.race_day_videos;
drop policy if exists race_day_videos_write_del on public.race_day_videos;
drop policy if exists race_day_videos_admin on public.race_day_videos;

create policy race_day_videos_admin
  on public.race_day_videos
  for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

notify pgrst, 'reload schema';
