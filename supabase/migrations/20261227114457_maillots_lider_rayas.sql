-- Maillots de líder con rayas horizontales: race_classifications."jerseyPattern"
-- admite 'stripes' (blanco con rayas horizontales de colorHex, como los de la
-- Volta a Catalunya) además de 'dots'. race_jerseys ya propaga cualquier valor
-- de jerseyPattern en designKey ('leader:<clase>:stripes'); las versiones
-- anteriores de las apps siguen pintando el maillot liso de colorHex.
-- Solo toca race_classifications y la caché de maillots.

alter table public.race_classifications
  drop constraint "race_classifications_jerseyPattern_check",
  add constraint "race_classifications_jerseyPattern_check"
    check ("jerseyPattern" in ('dots', 'stripes'));

comment on column public.race_classifications."jerseyPattern" is
  'Motivo del maillot: dots = blanco con lunares de colorHex; stripes = blanco con rayas horizontales de colorHex; NULL = liso de colorHex.';

update public.race_classifications rc
   set "jerseyPattern" = 'stripes',
       "colorSource" = case
         when rc."colorSource" is null then null
         else jsonb_set(
           rc."colorSource",
           '{description}',
           to_jsonb(
             case rc."classKind"
               when 'gc' then 'blanco con rayas verdes'
               when 'points' then 'blanco con rayas azules'
               when 'kom' then 'blanco con rayas rojas'
               when 'youth' then 'blanco con rayas naranjas'
               else coalesce(rc."colorSource"->>'description', '')
             end
           )
         )
       end,
       "updatedAt" = now()
  from public.races r
 where r.id = rc."raceId"
   and r.slug in ('volta-a-catalunya-2026', 'volta-a-catalunya-2027')
   and rc."classKind" in ('gc', 'points', 'kom', 'youth')
   and rc."colorHex" is not null;

delete from private.race_jerseys_cache;
