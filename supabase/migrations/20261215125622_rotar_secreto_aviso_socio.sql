-- Rota el secreto del aviso de cambio de un socio externo (aviso_destino_socio):
-- el valor anterior apareció en la salida de una comprobación el 2026-12-15.
-- El nuevo se genera dentro de la base; el plugin lo recoge con
-- partner_key_notice_secret() al guardar la clave o al fallar la verificación.
select vault.update_secret(
  (select id from vault.secrets where name = 'aviso_destino_socio'),
  encode(extensions.gen_random_bytes(32), 'hex')
);
