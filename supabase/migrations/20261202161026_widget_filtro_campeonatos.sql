-- Filtro «Campeonatos» de carretera en el widget: `p_filter` acepta el grupo
-- `class:wt,pro,champ,dev`, espejo de js/category-filter.js y RoadRaceFilter (iOS
-- y Android), con el Mundial, los Continentales y los Nacionales en `champ`.
-- El grupo `level:wt,pro,dev` (apps 5.2.4 a 5.2.8, hasta el versionCode 770), con el Mundial en `wt` y
-- los demás campeonatos en `pro`, y los valores de la 5.2.3 no cambian. Misma
-- firma y privilegios.
CREATE OR REPLACE FUNCTION public.widget_road_matches(p_filter text, p_category text, p_gender text, p_country text, p_name text)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH v AS (
    SELECT lower(coalesce(p_filter, 'all')) AS f, coalesce(p_category, '') AS cat,
           coalesce(p_gender, '') AS g, upper(coalesce(p_country, '')) AS cc, coalesce(p_name, '') AS n)
  SELECT CASE
    WHEN f = 'all' THEN true
    WHEN f LIKE '%:%' THEN
      (f !~ '(^|;)level:' OR coalesce((CASE
        WHEN cat IN ('1.UWT', '2.UWT', '1.WWT', '2.WWT', 'WC') THEN 'wt'
        WHEN cat IN ('1.Pro', '2.Pro', '1.1', '2.1', 'CC', 'CN') THEN 'pro'
        WHEN cat IN ('1.2', '2.2', '1.2U', '2.2U', '1.Ncup', '2.Ncup', '1.NE', '2.NE') THEN 'dev'
      END) = ANY(string_to_array((regexp_match(f, '(?:^|;)level:([a-z,]*)'))[1], ',')), false))
      AND (f !~ '(^|;)class:' OR coalesce((CASE
        WHEN cat IN ('1.UWT', '2.UWT', '1.WWT', '2.WWT') THEN 'wt'
        WHEN cat IN ('1.Pro', '2.Pro', '1.1', '2.1') THEN 'pro'
        WHEN cat IN ('WC', 'CC', 'CN') THEN 'champ'
        WHEN cat IN ('1.2', '2.2', '1.2U', '2.2U', '1.Ncup', '2.Ncup', '1.NE', '2.NE') THEN 'dev'
      END) = ANY(string_to_array((regexp_match(f, '(?:^|;)class:([a-z,]*)'))[1], ',')), false))
      AND (f !~ '(^|;)gender:'
        OR (cat IN ('WC', 'CC') AND n ~* 'relevo mixto|mixed relay')
        OR g NOT IN ('male', 'female')
        OR g = ANY(string_to_array((regexp_match(f, '(?:^|;)gender:([a-z,]*)'))[1], ',')))
    WHEN cat = 'CN' THEN
      n !~* '\msub-?23\M|\mu-?23\M' AND (
        f = 'pro'
        OR (f = 'male' AND NOT (n ~* '\mfemenin' OR (g = 'female' AND n !~* '\mmasculin')))
        OR (f = 'female' AND (n ~* '\mfemenin' OR (g = 'female' AND n !~* '\mmasculin'))))
    ELSE
      (CASE f
        WHEN 'pro' THEN cat NOT IN ('1.2', '2.2')
          AND (cat NOT IN ('1.2U', '2.2U') OR n ILIKE '%tour del porvenir%')
        WHEN 'uwt' THEN cat IN ('1.UWT', '2.UWT')
        WHEN 'wwt' THEN cat IN ('1.WWT', '2.WWT')
        WHEN 'male' THEN (g = 'male' OR (cat IN ('WC', 'CC') AND n ~* 'relevo mixto|mixed relay'))
          AND cat NOT IN ('1.2', '2.2')
          AND (cat NOT IN ('1.2U', '2.2U') OR n ILIKE '%tour del porvenir%')
        WHEN 'female' THEN (g = 'female' OR (cat IN ('WC', 'CC') AND n ~* 'relevo mixto|mixed relay'))
          AND (cat NOT IN ('1.2U', '2.2U') OR n ILIKE '%tour del porvenir%')
          AND (cat NOT IN ('1.2', '2.2') OR cc IN (
            'AD','AL','AT','BA','BE','BG','BY','CH','CY','CZ','DE','DK','EE','ES','FI','FR','GB','GR',
            'HR','HU','IE','IS','IT','LI','LT','LU','LV','MC','MD','ME','MK','MT','NL','NO','PL','PT',
            'RO','RS','RU','SE','SI','SK','SM','TR','UA','VA','XK'))
        ELSE true
      END)
      AND (cat NOT IN ('WC', 'CC') OR n ~* 'europa|europe|mundo')
  END FROM v;
$$;
