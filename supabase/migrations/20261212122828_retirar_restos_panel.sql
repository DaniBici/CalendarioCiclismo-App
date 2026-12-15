-- Restos de las secciones retiradas del panel (2026-12-12, docs/memory/panel-alcance.md).
-- La vista Operaciones era el único cliente de estas dos envolturas administrativas.
-- Los agentes consultan y encolan con private.get_automation_monitor() y
-- private.dispatch_broadcasts_sync(), que se conservan.
DROP FUNCTION public.admin_get_automation_monitor();
DROP FUNCTION public.admin_trigger_broadcasts_sync();

-- El bucket privado uci-reports solo lo leía el panel; nadie lo escribe desde
-- 2026-07-27. El bucket se elimina por la API de Storage.
DROP POLICY uci_reports_auth_read ON storage.objects;
