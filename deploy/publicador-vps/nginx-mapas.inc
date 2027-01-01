# Mapas y zonas de la web. Se incluye a nivel http.
# Mercado de fichajes: cada equipo y cada división tienen su documento completo.
map "$arg_team|$arg_equipo" $mercado_equipo {
  default "";
  "~^([a-z0-9-]{1,100})\|" $1;
  "~^\|([a-z0-9-]{1,100})$" $1;
}
# Hoy de carretera: un documento por día de la ventana publicada.
map $arg_date $hoy_fecha {
  default "";
  "~^\d{4}-\d{2}-\d{2}$" $arg_date;
}
# Sin fecha, el documento de hoy; con una fecha sin documento, la página que lee datos.
map $arg_date $hoy_sin_fecha_es {
  "" /f/hoy-es/hoy/index.html;
  default /sin-documento;
}
map $arg_date $hoy_sin_fecha_en {
  "" /f/hoy-en/hoy/index.html;
  default /sin-documento;
}
map $arg_div $mercado_division {
  default "";
  "~^(PT|WWT|PRW)$" _$1;
}

# Fichas de equipo retiradas en junio de 2026 (/equipo/<slug>/, /en/team/<slug>/, /equipo.html?slug=|team=): su
# equipo en Equipos 2027 (/equipos/<slug>-2027/). Por nombre del equipo y, con ?team=, por id. Sin equipo en la
# temporada, la portada de Equipos (nginx-sitio.inc).
map $equipo_antiguo $equipo_nuevo {
  default "";
  ag-insurance-soudal ag-insurance-soudal-team-2027;
  alpecin-premier-tech alpecin-premier-tech-2027;
  bahrain-victorious bahrain-victorious-2027;
  bardiani-csf-7-saber bardiani-csf-7-saber-2027;
  burgos-burpellet-bh burgos-burpellet-bh-2027;
  caja-rural-seguros-rga caja-rural-seguros-rga-2027;
  canyon-sram canyon-sram-scalable-capital-2027;
  cofidis cofidis-2027;
  cofidis-women cofidis-women-team-2027;
  decathlon-cma-cgm decathlon-cma-cgm-team-2027;
  ef-education-easypost ef-education-easypost-2027;
  ef-education-oatly ef-education-2027;
  euskaltel-euskadi euskaltel-euskadi-2027;
  fdj-united-suez totalenergies-fdj-united-2027;
  fenix-premier-tech fenix-premier-tech-2027;
  groupama-fdj-united groupama-fdj-united-2027;
  human-powered-health human-powered-health-2027;
  jayco-alula team-jayco-greenedge-2027;
  laboral-kutxa-euskadi laboral-kutxa-fundacion-euskadi-2027;
  lidl-trek lidl-trek-2027;
  lidl-trek-femenino lidl-trek-we-2027;
  liv-alula-jayco team-jayco-greenedge-we-2027;
  lotto-intermarche lotto-intermarche-2027;
  lotto-intermarche-ladies lotto-intermarche-ladies-2027;
  ma-petite-entreprise ma-petite-entreprise-2027;
  mayenne-monbana-my-pie mayenne-monbana-my-pie-2027;
  mbh-bank-csb-telecom-fort mbh-bank-proteam-2027;
  modern-adventure modern-adventure-factor-racing-2027;
  movistar movistar-team-2027;
  movistar-femenino movistar-team-we-2027;
  netcompany-ineos netcompany-ineos-2027;
  novo-nordisk team-novo-2027;
  nsn nsn-cycling-team-2027;
  picnic-postnl team-picnic-postnl-2027;
  picnic-postnl-femenino team-picnic-postnl-we-2027;
  pinarello-q36-5 pinarello-q36-5-pro-cycling-team-2027;
  polti-visitmalta team-hayf-visitmalta-2027;
  red-bull-bora-hansgrohe red-bull-bora-hansgrohe-2027;
  sd-worx-protime team-sd-worx-protime-2027;
  solution-tech-nippo-rali toscana-nippo-rali-2027;
  soudal-quick-step soudal-safety-jogger-2027;
  st-michel-preference-home-auber-93-femenino st-michel-preference-home-auber93-2027;
  totalenergies team-xefi-2027;
  tudor tudor-pro-cycling-team-2027;
  uae-team-adq uae-team-l-imad-2027;
  uae-team-emirates-xrg uae-team-emirates-xrg-2027;
  unibet-rose-rockets unibet-rose-rockets-2027;
  uno-x-mobility uno-x-mobility-2027;
  uno-x-mobility-femenino uno-x-mobility-we-2027;
  visma-lease-a-bike lease-a-bike-men-s-pro-cycling-team-2027;
  visma-lease-a-bike-femenino rabobank-lease-a-bike-women-s-pro-cycling-team-2027;
  volkerwessels-femenino volkerwessels-cycling-team-2027;
  xds-astana xds-astana-team-2027;
  69279497-940e-4168-ae38-ef59ec547950 decathlon-cma-cgm-team-we-2027;
  team_1776702163218_ebmy3d movistar-team-2027;
  team_1776702578134_2wdzno lease-a-bike-men-s-pro-cycling-team-2027;
  team_1776702799483_dan5zs lidl-trek-2027;
  team_1776702951716_ezxsdy uae-team-emirates-xrg-2027;
  team_1776703052816_uexbsk red-bull-bora-hansgrohe-2027;
  team_1776703130449_us300h alpecin-premier-tech-2027;
  team_1776703182999_kk2zsf bahrain-victorious-2027;
  team_1776703256882_74u3ve decathlon-cma-cgm-team-2027;
  team_1776703309015_k4ixyq ef-education-easypost-2027;
  team_1776703473947_q1b5i9 groupama-fdj-united-2027;
  team_1776703552614_pyqigh lotto-intermarche-2027;
  team_1776703625379_kbsull nsn-cycling-team-2027;
  team_1776703755811_lbaphb soudal-safety-jogger-2027;
  team_1776703840961_zz7puu team-jayco-greenedge-2027;
  team_1776703895660_c8mgkk team-picnic-postnl-2027;
  team_1776703993260_yubupk uno-x-mobility-2027;
  team_1776704087509_e6azyq xds-astana-team-2027;
  team_1776704301126_0xf7vk cofidis-2027;
  team_1776704474025_wuq3wr pinarello-q36-5-pro-cycling-team-2027;
  team_1776704584941_aeypqm tudor-pro-cycling-team-2027;
  team_1776704786623_drt3pq caja-rural-seguros-rga-2027;
  team_1776705081939_olxbwj team-xefi-2027;
  team_1776705190489_lx26od unibet-rose-rockets-2027;
  team_1776705387471_62ymrg bardiani-csf-7-saber-2027;
  team_1776705480088_lg1a43 mbh-bank-proteam-2027;
  team_1776705681103_iohs0z toscana-nippo-rali-2027;
  team_1776705783470_ii0i0m team-hayf-visitmalta-2027;
  team_1776714380056_7kzbtn burgos-burpellet-bh-2027;
  team_1776714490672_r88dfo euskaltel-euskadi-2027;
  team_1776714541189_3v5tpl team-novo-2027;
  team_1776714655588_6ae9cr ag-insurance-soudal-team-2027;
  team_1776714955304_ng13hf ef-education-2027;
  team_1776715017170_w96ftz totalenergies-fdj-united-2027;
  team_1776715068053_p0pqch fenix-premier-tech-2027;
  team_1776715116251_asy20x human-powered-health-2027;
  team_1776715134951_nufhxh team-jayco-greenedge-we-2027;
  team_1776715284567_76xqkf team-sd-worx-protime-2027;
  team_1776715516916_9d8gwc laboral-kutxa-fundacion-euskadi-2027;
  team_1776715615381_8kbwig ma-petite-entreprise-2027;
  team_1776715672148_9njdjy mayenne-monbana-my-pie-2027;
  team_1776715791581_5z1fd7 volkerwessels-cycling-team-2027;
  team_1776750124382_p457m5 modern-adventure-factor-racing-2027;
  team_1777379215624_qymkfj netcompany-ineos-2027;
  team_1780079086533_019dq3 canyon-sram-scalable-capital-2027;
  team_47f82f2c644743bd lotto-intermarche-ladies-2027;
  team_52caa8d69d274529 cofidis-women-team-2027;
  team_female_lidl_trek lidl-trek-we-2027;
  team_female_movistar movistar-team-we-2027;
  team_female_picnic_postnl team-picnic-postnl-we-2027;
  team_female_st_michel_auber93 st-michel-preference-home-auber93-2027;
  team_female_unox uno-x-mobility-we-2027;
  team_female_visma rabobank-lease-a-bike-women-s-pro-cycling-team-2027;
  team_uae_l_imad_2026 uae-team-l-imad-2027;
}

# URLs de Equipos publicadas sin año (y con -me en masculinos repetidos) hasta el 2026-12-25: 301 a su página con -2027.
map $equipo_sin_anio $equipo_con_anio {
  default "";
  ag-insurance-soudal-team ag-insurance-soudal-team-2027;
  alpecin-premier-tech alpecin-premier-tech-2027;
  bahrain-victorious bahrain-victorious-2027;
  bardiani-csf-7-saber bardiani-csf-7-saber-2027;
  burgos-burpellet-bh burgos-burpellet-bh-2027;
  caja-rural-seguros-rga caja-rural-seguros-rga-2027;
  canyon-sram-scalable-capital canyon-sram-scalable-capital-2027;
  cofidis cofidis-2027;
  cofidis-women-team cofidis-women-team-2027;
  decathlon-cma-cgm-team decathlon-cma-cgm-team-2027;
  decathlon-cma-cgm-team-me decathlon-cma-cgm-team-2027;
  decathlon-cma-cgm-team-we decathlon-cma-cgm-team-we-2027;
  ef-education ef-education-2027;
  ef-education-easypost ef-education-easypost-2027;
  euskaltel-euskadi euskaltel-euskadi-2027;
  fenix-premier-tech fenix-premier-tech-2027;
  groupama-fdj-united groupama-fdj-united-2027;
  human-powered-health human-powered-health-2027;
  laboral-kutxa-fundacion-euskadi laboral-kutxa-fundacion-euskadi-2027;
  lease-a-bike-men-s-pro-cycling-team lease-a-bike-men-s-pro-cycling-team-2027;
  lidl-trek lidl-trek-2027;
  lidl-trek-me lidl-trek-2027;
  lidl-trek-we lidl-trek-we-2027;
  lotto-intermarche lotto-intermarche-2027;
  lotto-intermarche-ladies lotto-intermarche-ladies-2027;
  ma-petite-entreprise ma-petite-entreprise-2027;
  mayenne-monbana-my-pie mayenne-monbana-my-pie-2027;
  mbh-bank-proteam mbh-bank-proteam-2027;
  modern-adventure-factor-racing modern-adventure-factor-racing-2027;
  movistar-team movistar-team-2027;
  movistar-team-me movistar-team-2027;
  movistar-team-we movistar-team-we-2027;
  netcompany-ineos netcompany-ineos-2027;
  nsn-cycling-team nsn-cycling-team-2027;
  pinarello-q36-5-pro-cycling-team pinarello-q36-5-pro-cycling-team-2027;
  rabobank-lease-a-bike-women-s-pro-cycling-team rabobank-lease-a-bike-women-s-pro-cycling-team-2027;
  red-bull-bora-hansgrohe red-bull-bora-hansgrohe-2027;
  soudal-safety-jogger soudal-safety-jogger-2027;
  st-michel-preference-home-auber93 st-michel-preference-home-auber93-2027;
  team-hayf-sports-visitmalta team-hayf-visitmalta-2027;
  team-hayf-sports-visitmalta-2027 team-hayf-visitmalta-2027;
  team-jayco-greenedge team-jayco-greenedge-2027;
  team-jayco-greenedge-me team-jayco-greenedge-2027;
  team-jayco-greenedge-we team-jayco-greenedge-we-2027;
  team-novo team-novo-2027;
  team-picnic-postnl team-picnic-postnl-2027;
  team-picnic-postnl-me team-picnic-postnl-2027;
  team-picnic-postnl-we team-picnic-postnl-we-2027;
  team-sd-worx-protime team-sd-worx-protime-2027;
  team-xefi team-xefi-2027;
  toscana-nippo-rali toscana-nippo-rali-2027;
  totalenergies-fdj-united totalenergies-fdj-united-2027;
  tudor-pro-cycling-team tudor-pro-cycling-team-2027;
  uae-team-emirates-xrg uae-team-emirates-xrg-2027;
  uae-team-l-imad uae-team-l-imad-2027;
  unibet-rose-rockets unibet-rose-rockets-2027;
  uno-x-mobility uno-x-mobility-2027;
  uno-x-mobility-me uno-x-mobility-2027;
  uno-x-mobility-we uno-x-mobility-we-2027;
  volkerwessels-cycling-team volkerwessels-cycling-team-2027;
  xds-astana-team xds-astana-team-2027;
}

# Límites por visitante: la web deja de tener CDN delante.
# Buscadores y rastreadores oficiales de búsqueda/consulta LLM: exentos de topes en páginas HTML.
# Los rastreadores de entrenamiento (GPTBot, ClaudeBot, Google-Extended, CCBot, Meta-ExternalAgent…)
# no están en esta lista y además figuran como Disallow en robots.txt.
map $http_user_agent $cc_bot_permitido {
  default 0;
  "~*(Googlebot|Bingbot|Applebot|DuckDuckBot|YandexBot|Slurp)" 1;
  "~*(OAI-SearchBot|ChatGPT-User|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User|Meta-ExternalFetcher|MistralAI-User|cohere-ai|Amazonbot)" 1;
}
# Agentes de raspado artesanal y librerías HTTP de script: 429 en páginas HTML (salvo VPS local y bots permitidos).
map $http_user_agent $cc_ua_scraper {
  default 0;
  "" 1;
  "node" 1;
  "~*^(undici|axios|got/|python-requests|python-urllib|httpx|aiohttp|Scrapy|curl/|Wget/|Go-http-client|libwww-perl)" 1;
  "~*cycling-data research" 1;
  "~*Claude/[0-9]" 1;
  "~*ShapBot" 1;
  # 2 = 429 en cualquier ruta (no solo HTML): Bytespider rota IPs y se lleva sobre todo SVG.
  "~*Bytespider" 2;
  # 2 = 429 en cualquier ruta: MirendilBot hizo 9684 req/24h desde 24 IPs (incl. PDFs repetidos).
  "~*MirendilBot" 2;
}
map "$remote_addr|$uri|$cc_bot_permitido|$cc_ua_scraper" $cc_bloquear_scraper {
  default 0;
  "~^(?!127\.0\.0\.1\||159\.195\.114\.62\|).*(?:/|\.html)\|0\|1$" 1;
  "~^(?!127\.0\.0\.1\||159\.195\.114\.62\|).*\|0\|2$" 1;
}
# Límite de ritmo en fichas (/equipos/, /corredores/) y resto de HTML para frenar raspadores masivos sin afectar a usuarios ni buscadores/LLM.
map "$remote_addr|$cc_bot_permitido" $cc_ficha_limit_key {
  default $binary_remote_addr;
  "~^(127\.0\.0\.1|159\.195\.114\.62)\|" "";
  "~\|1$" "";
}
map "$remote_addr|$uri|$cc_bot_permitido" $cc_html_limit_key {
  default "";
  "~^(?!127\.0\.0\.1\||159\.195\.114\.62\|).*(?:/|\.html)\|0$" $binary_remote_addr;
}
limit_req_zone $binary_remote_addr zone=cc_datos:10m rate=60r/s;
limit_req_zone $binary_remote_addr zone=cc_funciones:10m rate=5r/s;
limit_req_zone $cc_ficha_limit_key zone=cc_fichas:10m rate=12r/m;
limit_req_zone $cc_html_limit_key zone=cc_html:10m rate=30r/m;
limit_conn_zone $binary_remote_addr zone=cc_conexiones:10m;
limit_req_status 429;
limit_conn_status 429;
