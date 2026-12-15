# Migraciones pendientes

Migraciones redactadas y no aplicadas en producción. Fuera de
`supabase/migrations/` para que ninguna herramienta las aplique sin decisión
expresa. Al aplicarlas con `apply_migration`, crear el archivo definitivo en
`supabase/migrations/` con la versión registrada (ver
`docs/runbooks/migraciones.md`) y eliminar el borrador de esta carpeta.

No hay borradores de ida pendientes (2026-12-09).

Las cuatro migraciones de privilegios, políticas, índice y RPC de push se
aplicaron ese día. Su SQL de ida está en `supabase/migrations/` con la versión
registrada. No existe otra carpeta de marchas atrás: los `.down.sql` se quedan
aquí, sin prefijo de versión, para no contarlos como migraciones nuevas. No se
aplican ni se registran. Si hay que deshacer una ya registrada, el texto del
`.down.sql` es una migración nueva.

- `revoke_anon_table_writes.down.sql` — `20261209105241`
- `split_duplicate_select_policies.down.sql` — `20261209105306`
- `index_uci_ranking_penalties_stage_ref.down.sql` — `20261209105321`
- `retire_legacy_push_rpcs.down.sql` — `20261209105403`
