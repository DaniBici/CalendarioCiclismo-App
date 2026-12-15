-- Desactiva el aviso de cambio a las webs de la Clàssica y del club (Dani, 2026-12-05).
-- Las webs ya no se generan desde destino-externo: desde el 2026-12-05 son WordPress en el alojamiento del club
-- (ccmestivella.com y club.ccmestivella.com) y nadie lee estos avisos. Se conserva la lista de carreras vigiladas;
-- los cambios se acumulan en la cola y, si se reactiva el destino, se envía uno por carrera.
UPDATE private.change_notice_endpoints SET enabled = false WHERE id = 'destino-externo';
