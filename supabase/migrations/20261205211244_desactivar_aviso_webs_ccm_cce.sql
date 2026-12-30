-- Desactiva el aviso de cambio al destino externo (2026-12-05).
-- Las webs ya no se generan desde destino-externo y nadie lee estos avisos. Se conserva la lista de carreras vigiladas;
-- los cambios se acumulan en la cola y, si se reactiva el destino, se envía uno por carrera.
UPDATE private.change_notice_endpoints SET enabled = false WHERE id = 'destino-externo';
