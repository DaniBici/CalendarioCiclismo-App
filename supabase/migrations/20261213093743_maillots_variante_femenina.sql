-- Variante femenina de un diseño de campeón («clave:female»): las campeonas de
-- África visten de rosa. Las apps la buscan antes que la clave base en carreras
-- femeninas; sin variante, usan la base.
alter table public.champion_jersey_designs drop constraint champion_jersey_designs_key_check;
alter table public.champion_jersey_designs add constraint champion_jersey_designs_key_check
  check ("key" ~ '^(world|continental:(europe|asia|americas|oceania|africa)|national:[A-Z]{2})(:female)?$');
