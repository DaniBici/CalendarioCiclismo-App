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
# equipo en Equipos 2027 (/equipos/<slug>/). Por nombre del equipo y, con ?team=, por id. Sin equipo en la
# temporada, la portada de Equipos (nginx-sitio.inc).
map $equipo_antiguo $equipo_nuevo {
  default "";
  ag-insurance-soudal ag-insurance-soudal-team;
  alpecin-premier-tech alpecin-premier-tech;
  bahrain-victorious bahrain-victorious;
  bardiani-csf-7-saber bardiani-csf-7-saber;
  burgos-burpellet-bh burgos-burpellet-bh;
  caja-rural-seguros-rga caja-rural-seguros-rga;
  canyon-sram canyon-sram-scalable-capital;
  cofidis cofidis;
  cofidis-women cofidis-women-team;
  decathlon-cma-cgm decathlon-cma-cgm-team-me;
  ef-education-easypost ef-education-easypost;
  ef-education-oatly ef-education;
  euskaltel-euskadi euskaltel-euskadi;
  fdj-united-suez totalenergies-fdj-united;
  fenix-premier-tech fenix-premier-tech;
  groupama-fdj-united groupama-fdj-united;
  human-powered-health human-powered-health;
  jayco-alula team-jayco-greenedge-me;
  laboral-kutxa-euskadi laboral-kutxa-fundacion-euskadi;
  lidl-trek lidl-trek-me;
  lidl-trek-femenino lidl-trek-we;
  liv-alula-jayco team-jayco-greenedge-we;
  lotto-intermarche lotto-intermarche;
  lotto-intermarche-ladies lotto-intermarche-ladies;
  ma-petite-entreprise ma-petite-entreprise;
  mayenne-monbana-my-pie mayenne-monbana-my-pie;
  mbh-bank-csb-telecom-fort mbh-bank-proteam;
  modern-adventure modern-adventure-factor-racing;
  movistar movistar-team-me;
  movistar-femenino movistar-team-we;
  netcompany-ineos netcompany-ineos;
  novo-nordisk team-novo;
  nsn nsn-cycling-team;
  picnic-postnl team-picnic-postnl-me;
  picnic-postnl-femenino team-picnic-postnl-we;
  pinarello-q36-5 pinarello-q36-5-pro-cycling-team;
  polti-visitmalta team-hayf-sports-visitmalta;
  red-bull-bora-hansgrohe red-bull-bora-hansgrohe;
  sd-worx-protime team-sd-worx-protime;
  solution-tech-nippo-rali toscana-nippo-rali;
  soudal-quick-step soudal-safety-jogger;
  st-michel-preference-home-auber-93-femenino st-michel-preference-home-auber93;
  totalenergies team-xefi;
  tudor tudor-pro-cycling-team;
  uae-team-adq uae-team-l-imad;
  uae-team-emirates-xrg uae-team-emirates-xrg;
  unibet-rose-rockets unibet-rose-rockets;
  uno-x-mobility uno-x-mobility-me;
  uno-x-mobility-femenino uno-x-mobility-we;
  visma-lease-a-bike lease-a-bike-men-s-pro-cycling-team;
  visma-lease-a-bike-femenino rabobank-lease-a-bike-women-s-pro-cycling-team;
  volkerwessels-femenino volkerwessels-cycling-team;
  xds-astana xds-astana-team;
  69279497-940e-4168-ae38-ef59ec547950 decathlon-cma-cgm-team-we;
  team_1776702163218_ebmy3d movistar-team-me;
  team_1776702578134_2wdzno lease-a-bike-men-s-pro-cycling-team;
  team_1776702799483_dan5zs lidl-trek-me;
  team_1776702951716_ezxsdy uae-team-emirates-xrg;
  team_1776703052816_uexbsk red-bull-bora-hansgrohe;
  team_1776703130449_us300h alpecin-premier-tech;
  team_1776703182999_kk2zsf bahrain-victorious;
  team_1776703256882_74u3ve decathlon-cma-cgm-team-me;
  team_1776703309015_k4ixyq ef-education-easypost;
  team_1776703473947_q1b5i9 groupama-fdj-united;
  team_1776703552614_pyqigh lotto-intermarche;
  team_1776703625379_kbsull nsn-cycling-team;
  team_1776703755811_lbaphb soudal-safety-jogger;
  team_1776703840961_zz7puu team-jayco-greenedge-me;
  team_1776703895660_c8mgkk team-picnic-postnl-me;
  team_1776703993260_yubupk uno-x-mobility-me;
  team_1776704087509_e6azyq xds-astana-team;
  team_1776704301126_0xf7vk cofidis;
  team_1776704474025_wuq3wr pinarello-q36-5-pro-cycling-team;
  team_1776704584941_aeypqm tudor-pro-cycling-team;
  team_1776704786623_drt3pq caja-rural-seguros-rga;
  team_1776705081939_olxbwj team-xefi;
  team_1776705190489_lx26od unibet-rose-rockets;
  team_1776705387471_62ymrg bardiani-csf-7-saber;
  team_1776705480088_lg1a43 mbh-bank-proteam;
  team_1776705681103_iohs0z toscana-nippo-rali;
  team_1776705783470_ii0i0m team-hayf-sports-visitmalta;
  team_1776714380056_7kzbtn burgos-burpellet-bh;
  team_1776714490672_r88dfo euskaltel-euskadi;
  team_1776714541189_3v5tpl team-novo;
  team_1776714655588_6ae9cr ag-insurance-soudal-team;
  team_1776714955304_ng13hf ef-education;
  team_1776715017170_w96ftz totalenergies-fdj-united;
  team_1776715068053_p0pqch fenix-premier-tech;
  team_1776715116251_asy20x human-powered-health;
  team_1776715134951_nufhxh team-jayco-greenedge-we;
  team_1776715284567_76xqkf team-sd-worx-protime;
  team_1776715516916_9d8gwc laboral-kutxa-fundacion-euskadi;
  team_1776715615381_8kbwig ma-petite-entreprise;
  team_1776715672148_9njdjy mayenne-monbana-my-pie;
  team_1776715791581_5z1fd7 volkerwessels-cycling-team;
  team_1776750124382_p457m5 modern-adventure-factor-racing;
  team_1777379215624_qymkfj netcompany-ineos;
  team_1780079086533_019dq3 canyon-sram-scalable-capital;
  team_47f82f2c644743bd lotto-intermarche-ladies;
  team_52caa8d69d274529 cofidis-women-team;
  team_female_lidl_trek lidl-trek-we;
  team_female_movistar movistar-team-we;
  team_female_picnic_postnl team-picnic-postnl-we;
  team_female_st_michel_auber93 st-michel-preference-home-auber93;
  team_female_unox uno-x-mobility-we;
  team_female_visma rabobank-lease-a-bike-women-s-pro-cycling-team;
  team_uae_l_imad_2026 uae-team-l-imad;
}

# Límites por visitante: la web deja de tener CDN delante.
# Buscadores y rastreadores oficiales de LLM: exentos de topes en páginas HTML.
map $http_user_agent $cc_bot_permitido {
  default 0;
  "~*(Googlebot|Google-Extended|GoogleOther|Bingbot|Applebot|DuckDuckBot|YandexBot|Slurp)" 1;
  "~*(GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-Web|Claude-SearchBot|Claude-User|anthropic-ai|PerplexityBot|Perplexity-User|Meta-ExternalAgent|Meta-ExternalFetcher|MistralAI-User|cohere-ai|Amazonbot)" 1;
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
}
map "$remote_addr|$uri|$cc_bot_permitido|$cc_ua_scraper" $cc_bloquear_scraper {
  default 0;
  "~^(?!127\.0\.0\.1\||159\.195\.114\.62\|).*(?:/|\.html)\|0\|1$" 1;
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
