-- cx_replace_results (SECURITY INVOKER) escribe "winnerTie" desde 20261212122323_ex_aequo_photo_finish.
-- cc_results_worker solo tiene UPDATE por columnas en cx_race_categories y le faltaba la nueva:
-- las importaciones automáticas de CX fallaban con «permission denied for table cx_race_categories».
GRANT UPDATE ("winnerTie") ON public.cx_race_categories TO cc_results_worker;
