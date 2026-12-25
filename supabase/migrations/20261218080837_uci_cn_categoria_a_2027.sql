-- Categoría A de los Campeonatos Nacionales de élite en 2027.
-- Regla (la misma que en 2026): A = nación con al menos un participante en la
-- prueba élite en línea del Campeonato del Mundo del año anterior; aquí, las
-- listas de salida del Mundial 2026 (línea masculino 183 corredores, femenino
-- 140). Se excluye RU: figura como código de país de corredores que compiten
-- como neutrales individuales, no como nación. Los años no configurados siguen
-- devolviendo NULL: nunca se inventa A/B. 2026 queda intacto.
CREATE OR REPLACE FUNCTION private.uci_cn_category_a(
  p_year integer,
  p_gender text,
  p_country_code text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_year NOT IN (2026, 2027) OR p_country_code IS NULL THEN NULL
    WHEN p_year = 2026 AND p_gender = 'female' THEN upper(p_country_code) = ANY (ARRAY[
      'AF','AT','AU','BE','BJ','BW','CA','CH','CN','CO','DE','DK','ES','ET',
      'FR','GB','GN','GR','GT','HK','HU','IT','KE','KM','KZ','MU','MX','NL',
      'NO','NZ','PL','RW','SE','SI','SN','TZ','TT','UA','UG','US','UZ','VE',
      'ZA'
    ]::text[])
    WHEN p_year = 2026 THEN upper(p_country_code) = ANY (ARRAY[
      'AU','BE','BR','BZ','CA','CH','CN','CO','CR','CZ','DE','DK','DZ','EC',
      'EE','ER','ES','FR','GB','GD','GR','GT','GY','HU','IE','IL','IT','JP',
      'KE','LV','MC','ML','MN','MU','MX','NL','NO','PA','PT','RO','RS','RW',
      'SI','SK','SL','SN','ST','TH','TR','UA','UG','US','UZ','VE','ZA'
    ]::text[])
    WHEN p_gender = 'female' THEN upper(p_country_code) = ANY (ARRAY[
      'AT','AU','BE','BG','BR','CA','CH','CL','CN','CO','CY','DE','DK','DZ',
      'EE','ER','ES','FI','FR','GB','GR','GT','HU','ID','IL','IR','IT','JP',
      'KE','KM','KZ','LU','MU','MX','NA','NL','NO','NZ','PA','PH','PL','PT',
      'PY','RW','SA','SE','SI','SK','SN','TH','TT','UA','US','UZ','ZA','ZW'
    ]::text[])
    ELSE upper(p_country_code) = ANY (ARRAY[
      'AT','AU','BE','BM','BR','BZ','CA','CH','CL','CN','CO','CR','CY','CZ',
      'DE','DK','DM','DZ','EC','EE','ER','ES','FR','GB','GR','GT','GW','HN',
      'HU','IE','IL','IR','IT','JP','KZ','LU','LV','MC','MN','MT','MU','MX',
      'NL','NO','NZ','PA','PL','PT','RO','RS','SA','SE','SI','SK','TH','UA',
      'US','UY','UZ','ZA'
    ]::text[])
  END
$$;

REVOKE ALL ON FUNCTION private.uci_cn_category_a(integer, text, text)
  FROM PUBLIC, anon, authenticated;
