-- El 1-ene la «temporada en curso» pasa a ser 2027 y ya existen filas curadas de
-- 2027 en team_seasons (creadas durante 2026 desde el editor de temporada). Sin
-- este filtro, el primer UPDATE sobre `teams` en 2027 copiaría el estado de
-- 2026 de `teams` sobre esas filas. Una fila creada antes del 1-ene de su año es
-- una temporada adelantada: solo la editan admin_save_team_season y los
-- procesos de temporada; el trigger deja de pisarla. Las filas creadas durante
-- su año (todas las de 2026) siguen sincronizándose igual que hasta ahora.
CREATE OR REPLACE FUNCTION public.sync_team_to_season()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_year integer:=extract(year FROM now())::integer;
BEGIN
  IF current_setting('app.historical_catalog',true)='on' OR NEW."specialEdition" IS TRUE THEN RETURN NEW; END IF;
  IF NEW."firstSeason" IS NOT NULL AND NEW."firstSeason">v_year THEN RETURN NEW; END IF;
  INSERT INTO public.team_seasons AS ts(id,"teamId",year,name,"nameAliases",category,gender,
    "headerBg","headerText","badgeTorsoCenter","badgeTorsoSides","badgeInnerCircle","badgeShorts",translations,"createdAt","updatedAt")
  VALUES(NEW.id||'_'||v_year,NEW.id,v_year,NEW.name,NEW."nameAliases",NEW.category,NEW.gender,
    COALESCE(NEW."headerBg",'#1f2937'),COALESCE(NEW."headerText",'#ffffff'),COALESCE(NEW."badgeTorsoCenter",'#ffffff'),
    COALESCE(NEW."badgeTorsoSides",'#000000'),NEW."badgeInnerCircle",COALESCE(NEW."badgeShorts",'#000000'),'{}',now(),now())
  ON CONFLICT("teamId",year) DO UPDATE SET name=EXCLUDED.name,"nameAliases"=EXCLUDED."nameAliases",category=EXCLUDED.category,
    gender=EXCLUDED.gender,"headerBg"=EXCLUDED."headerBg","headerText"=EXCLUDED."headerText",
    "badgeTorsoCenter"=EXCLUDED."badgeTorsoCenter","badgeTorsoSides"=EXCLUDED."badgeTorsoSides",
    "badgeInnerCircle"=EXCLUDED."badgeInnerCircle","badgeShorts"=EXCLUDED."badgeShorts","updatedAt"=now()
  WHERE ts."createdAt" >= make_timestamptz(v_year,1,1,0,0,0,'UTC');
  RETURN NEW;
END;
$function$;
