// Nombres fijos, en paridad con PAIS_ES del generador, sin depender de ICU.
const CX_SEO_COUNTRIES = {
  AD:'Andorra',AE:'Emiratos Árabes Unidos',AF:'Afganistán',AL:'Albania',
  AM:'Armenia',AO:'Angola',AR:'Argentina',AT:'Austria',AU:'Australia',
  AZ:'Azerbaiyán',BA:'Bosnia y Herzegovina',BE:'Bélgica',BF:'Burkina Faso',
  BG:'Bulgaria',BH:'Baréin',BJ:'Benín',BM:'Bermudas',BO:'Bolivia',
  BR:'Brasil',BY:'Bielorrusia',CA:'Canadá',CD:'República Democrática del Congo',
  CH:'Suiza',CL:'Chile',CN:'China',CO:'Colombia',CR:'Costa Rica',
  CU:'Cuba',CY:'Chipre',CZ:'Chequia',DE:'Alemania',DK:'Dinamarca',
  DZ:'Argelia',EC:'Ecuador',EE:'Estonia',ER:'Eritrea',ES:'España',
  'ES-CT':'Cataluña','ES-GA':'Galicia','ES-PV':'País Vasco',
  'ES-AN':'Andalucía','ES-AR':'Aragón','ES-AS':'Asturias','ES-CB':'Cantabria',
  'ES-CE':'Ceuta','ES-CL':'Castilla y León','ES-CM':'Castilla-La Mancha',
  'ES-CN':'Canarias','ES-EX':'Extremadura','ES-IB':'Islas Baleares',
  'ES-MC':'Murcia','ES-MD':'Madrid','ES-ML':'Melilla','ES-NC':'Navarra',
  'ES-RI':'La Rioja','ES-VC':'Comunidad Valenciana',
  ET:'Etiopía',FI:'Finlandia',FR:'Francia',GB:'Reino Unido',GE:'Georgia',
  GR:'Grecia',GT:'Guatemala',GU:'Guam',HK:'Hong Kong',HN:'Honduras',
  HR:'Croacia',HU:'Hungría',ID:'Indonesia',IE:'Irlanda',IL:'Israel',
  IN:'India',IR:'Irán',IS:'Islandia',IT:'Italia',JP:'Japón',
  KE:'Kenia',KG:'Kirguistán',KR:'Corea del Sur',KZ:'Kazajistán',LA:'Laos',
  LT:'Lituania',LU:'Luxemburgo',LV:'Letonia',MA:'Marruecos',MC:'Mónaco',
  MN:'Mongolia',MT:'Malta',MU:'Mauricio',MX:'México',MY:'Malasia',
  NL:'Países Bajos',NO:'Noruega',NZ:'Nueva Zelanda',PA:'Panamá',
  PH:'Filipinas',PL:'Polonia',PT:'Portugal',PY:'Paraguay',RO:'Rumanía',
  RS:'Serbia',RU:'Rusia',RW:'Ruanda',SA:'Arabia Saudí',SE:'Suecia',
  SI:'Eslovenia',SK:'Eslovaquia',SV:'El Salvador',TH:'Tailandia',
  TR:'Turquía',TW:'Taiwán',TZ:'Tanzania',UA:'Ucrania',UG:'Uganda',
  US:'Estados Unidos',UY:'Uruguay',UZ:'Uzbekistán',VE:'Venezuela',
  VN:'Vietnam',XK:'Kosovo',ZA:'Sudáfrica',
};

// Espejo de COUNTRY_EN del generador.
const CX_SEO_COUNTRIES_EN = {
  AD:'Andorra',AE:'United Arab Emirates',AF:'Afghanistan',AL:'Albania',
  AM:'Armenia',AO:'Angola',AR:'Argentina',AT:'Austria',AU:'Australia',
  AZ:'Azerbaijan',BA:'Bosnia and Herzegovina',BE:'Belgium',
  BF:'Burkina Faso',BG:'Bulgaria',BH:'Bahrain',BJ:'Benin',BM:'Bermuda',
  BO:'Bolivia',BR:'Brazil',BY:'Belarus',CA:'Canada',CD:'DR Congo',
  CH:'Switzerland',CL:'Chile',CN:'China',CO:'Colombia',CR:'Costa Rica',
  CU:'Cuba',CY:'Cyprus',CZ:'Czechia',DE:'Germany',DK:'Denmark',
  DZ:'Algeria',EC:'Ecuador',EE:'Estonia',ER:'Eritrea',ES:'Spain',
  ET:'Ethiopia',FI:'Finland',FR:'France',GB:'United Kingdom',GE:'Georgia',
  GR:'Greece',GT:'Guatemala',GU:'Guam',HK:'Hong Kong',HN:'Honduras',
  HR:'Croatia',HU:'Hungary',ID:'Indonesia',IE:'Ireland',IL:'Israel',
  IN:'India',IR:'Iran',IS:'Iceland',IT:'Italy',JP:'Japan',KE:'Kenya',
  KG:'Kyrgyzstan',KR:'South Korea',KZ:'Kazakhstan',LA:'Laos',
  LT:'Lithuania',LU:'Luxembourg',LV:'Latvia',MA:'Morocco',MC:'Monaco',
  MN:'Mongolia',MT:'Malta',MU:'Mauritius',MX:'Mexico',MY:'Malaysia',
  NL:'Netherlands',NO:'Norway',NZ:'New Zealand',PA:'Panama',
  PH:'Philippines',PL:'Poland',PT:'Portugal',PY:'Paraguay',RO:'Romania',
  RS:'Serbia',RU:'Russia',RW:'Rwanda',SA:'Saudi Arabia',SE:'Sweden',
  SI:'Slovenia',SK:'Slovakia',SV:'El Salvador',TH:'Thailand',TR:'Türkiye',
  TW:'Taiwan',TZ:'Tanzania',UA:'Ukraine',UG:'Uganda',US:'United States',
  UY:'Uruguay',UZ:'Uzbekistan',VE:'Venezuela',VN:'Vietnam',XK:'Kosovo',
  ZA:'South Africa',
};

const MONTHS_ES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MONTHS_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const HAS_CX = /(?:ciclocross|ciclocrós|cyclo-?cross|\bcx\b)/i;

const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const cityOf = venue => String(venue || '').replace(/\s*\([^)]*\)\s*$/, '').split(',')[0].trim();

function shortTournamentName(tournament, lang = 'es') {
  const raw = ((lang === 'en' ? tournament?.nameEn : null) || tournament?.name || '').trim();
  if (!raw) return '';
  const low = fold(raw);
  if (lang === 'en') {
    if (low === 'uci cyclocross world cup') return 'Cyclocross World Cup';
    if (low === 'telenet superprestige') return 'Superprestige';
    if (low === 'x2o badkamers trofee') return 'X2O Trofee';
    if (low === 'coupe de france de cyclo-cross') return 'Coupe de France Cyclocross';
    return raw;
  }
  if (low === 'copa del mundo uci') return 'Copa del Mundo';
  if (low === 'telenet superprestige') return 'Superprestige';
  if (low === 'x2o badkamers trofee') return 'X2O';
  return raw;
}

function formatShortDates(start, end, lang = 'es') {
  const months = lang === 'en' ? MONTHS_EN : MONTHS_ES;
  const parse = key => {
    const [y, m, d] = String(key || '').split('-').map(Number);
    return y && m && d ? { y, m, d } : null;
  };
  const a = parse(start), b = end && end !== start ? parse(end) : null;
  if (!a) return String(start || '');
  if (!b) return lang === 'en' ? `${a.d} ${months[a.m - 1]} ${a.y}` : `${a.d} de ${months[a.m - 1]} de ${a.y}`;
  if (a.y === b.y && a.m === b.m) {
    return lang === 'en' ? `${a.d}–${b.d} ${months[a.m - 1]} ${a.y}` : `${a.d}–${b.d} de ${months[a.m - 1]} de ${a.y}`;
  }
  if (a.y === b.y) {
    return lang === 'en'
      ? `${a.d} ${months[a.m - 1]} – ${b.d} ${months[b.m - 1]} ${a.y}`
      : `${a.d} de ${months[a.m - 1]} – ${b.d} de ${months[b.m - 1]} de ${a.y}`;
  }
  return lang === 'en'
    ? `${a.d} ${months[a.m - 1]} ${a.y} – ${b.d} ${months[b.m - 1]} ${b.y}`
    : `${a.d} de ${months[a.m - 1]} de ${a.y} – ${b.d} de ${months[b.m - 1]} de ${b.y}`;
}

// Paridad con cx_race_seo_name de tools/site/gen_og_pages.py.
export function cxRaceSeoName(race, lang = 'es') {
  const name = ((lang === 'en' ? race.nameEn : null) || race.name || '').trim();
  const venue = ((lang === 'en' ? race.venueEn : null) || race.venue || '').trim();
  const city = cityOf(venue);
  const year = String(race.dateKey || '').slice(0, 4);
  const yearSuffix = year && !name.includes(year) ? ` ${year}` : '';
  const tournament = race.cx_tournaments || null;
  const raceClass = race.class || '';
  const nameFold = fold(name), cityFold = fold(city);

  if (raceClass === 'CDM') {
    const prefix = lang === 'en' ? 'Cyclocross World Cup' : 'Copa del Mundo ciclocross';
    if (city && (nameFold === cityFold || nameFold.includes(cityFold))) {
      return `${prefix} ${city}${yearSuffix}`;
    }
    if (city) return `${prefix} ${city}${yearSuffix} (${name})`;
    return `${prefix} ${name}${yearSuffix}`;
  }

  if (raceClass === 'CM' || raceClass === 'CC' || raceClass === 'CN') {
    let base = name;
    if (!HAS_CX.test(base)) {
      if (lang === 'en') {
        base = /\bNational Championships\b/i.test(base)
          ? base.replace(/\bNational Championships\b/i, 'Cyclocross National Championships')
          : `${base} Cyclocross`;
      } else {
        base = `${base} de ciclocross`;
      }
    }
    const place = city && !nameFold.includes(cityFold) ? ` (${city})` : '';
    return `${base}${yearSuffix}${place}`;
  }

  if (tournament) {
    const tShort = shortTournamentName(tournament, lang);
    const cxTag = HAS_CX.test(name) || HAS_CX.test(tShort) ? '' : (lang === 'en' ? ' cyclocross' : ' ciclocross');
    if (city && nameFold === cityFold) {
      return `${tShort}${cxTag} ${name}${yearSuffix}`;
    }
    return `${name}${yearSuffix} (${tShort}${cxTag})`;
  }

  const cxTag = HAS_CX.test(name) ? '' : (lang === 'en' ? ' cyclocross' : ' ciclocross');
  return `${name}${cxTag}${yearSuffix}`;
}

function appendCountry(subject, country) {
  if (!country || fold(subject).includes(fold(country))) return subject;
  if (subject.endsWith(')')) return `${subject.slice(0, -1)}, ${country})`;
  return `${subject} (${country})`;
}

// Paridad con cx_race_seo de tools/site/gen_og_pages.py.
export function cxRaceSeo(race, page, _dateLabel, lang = 'es') {
  const seoName = cxRaceSeoName(race, lang);
  const dateShort = formatShortDates(race.dateKey, race.endDateKey, lang);
  const venue = ((lang === 'en' ? race.venueEn : null) || race.venue || '').trim();
  const city = cityOf(venue);
  const code = (race.countryCode || '').toUpperCase();
  const country = (lang === 'en' ? CX_SEO_COUNTRIES_EN[code] : CX_SEO_COUNTRIES[code]) || code;

  let descSubject = seoName;
  if (city && !fold(seoName).includes(fold(city))) {
    const prep = lang === 'en' ? 'in' : 'en';
    const ctry = country && !fold(seoName).includes(fold(country)) ? ` (${country})` : '';
    descSubject = `${seoName} ${prep} ${city}${ctry}`;
  } else {
    descSubject = appendCountry(seoName, country);
  }

  if (lang === 'en') {
    if (page === 'startlist') {
      return {
        title: `Startlist: ${seoName} - Calendario Ciclismo`,
        description: `Startlist and race numbers for ${descSubject}, ${dateShort}: riders by category, teams and start order.`,
      };
    }
    if (page === 'results') {
      return {
        title: `Results and standings: ${seoName} - Calendario Ciclismo`,
        description: `Full results and standings for ${descSubject}, ${dateShort}: winners, times and classifications by category.`,
      };
    }
    const tail = seoName.length <= 44 ? 'schedule, TV and results' : 'schedule and TV';
    return {
      title: `${seoName}: ${tail} - Calendario Ciclismo`,
      description: `${descSubject}, ${dateShort}: category schedules, how to watch on TV and streaming, startlist and results.`,
    };
  }

  if (page === 'startlist') {
    return {
      title: `Dorsales e inscritos ${seoName} - Calendario Ciclismo`,
      description: `Dorsales y lista de inscritos de ${descSubject}, ${dateShort}: corredores por categoría, equipos y orden de salida.`,
    };
  }
  if (page === 'results') {
    return {
      title: `Resultados y clasificaciones ${seoName} - Calendario Ciclismo`,
      description: `Resultados y clasificaciones de ${descSubject}, ${dateShort}: ganadores, tiempos y clasificación por categoría.`,
    };
  }
  const tail = seoName.length <= 44 ? 'horarios, TV y resultados' : 'horarios y TV';
  return {
    title: `${seoName}: ${tail} - Calendario Ciclismo`,
    description: `${descSubject}, ${dateShort}: horarios por categoría, dónde ver en TV y streaming, dorsales y resultados.`,
  };
}
