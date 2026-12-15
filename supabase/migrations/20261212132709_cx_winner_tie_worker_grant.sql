-- La migración ex_aequo_photo_finish añadió cx_race_categories."winnerTie" y
-- cx_replace_results lo escribe, pero el worker de resultados solo tenía UPDATE
-- por columna: sin este permiso toda importación CX nueva fallaba con
-- «permission denied for table cx_race_categories».
GRANT UPDATE ("winnerTie") ON public.cx_race_categories TO cc_results_worker;
