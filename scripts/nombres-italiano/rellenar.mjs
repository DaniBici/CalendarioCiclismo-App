// Rellena los nombres en italiano que usa el widget de socios: races."nameIt"
// de campeonatos y Juegos (regla sobre el nombre en castellano) y
// race_days."startLocationIt"/"finishLocationIt" con exónimos italianos. Solo
// escribe donde la columna está vacía y el resultado difiere de nameEn o del
// lugar en inglés. Las carreras cuyo nameEn sea una traducción al inglés llevan
// nameIt a mano (cc-alta-carrera).
//
//   node scripts/nombres-italiano/rellenar.mjs --year 2027            # propuesta, sin escribir
//   node scripts/nombres-italiano/rellenar.mjs --year 2027 --aplicar  # escribe
//   node scripts/nombres-italiano/rellenar.mjs --year 2027 --revisar  # compara con lo ya cargado
//
// Un país o un lugar nuevo sin entrada en ADJ o EXO se avisa y no se escribe.
import { withClient } from '../db/env.mjs';

const ADJ = {
 "Afganistán": "afghano",
 "Albania": "albanese",
 "Alemania": "tedesco",
 "Andorra": "andorrano",
 "Antigua y Barbuda": "di Antigua e Barbuda",
 "Arabia Saudí": "saudita",
 "Argelia": "algerino",
 "Asia": "asiatico",
 "Australia": "australiano",
 "Austria": "austriaco",
 "Azerbaiyán": "azero",
 "Barbados": "barbadiano",
 "Belice": "beliziano",
 "Benín": "beninese",
 "Bermudas": "delle Bermuda",
 "Bielorrusia": "bielorusso",
 "Bolivia": "boliviano",
 "Bosnia y Herzegovina": "bosniaco",
 "Brasil": "brasiliano",
 "Bulgaria": "bulgaro",
 "Burkina Faso": "del Burkina Faso",
 "Bélgica": "belga",
 "Cabo Verde": "capoverdiano",
 "Camerún": "camerunense",
 "Canadá": "canadese",
 "Caribe": "caraibico",
 "Centroamericano": "centroamericano",
 "Chequia": "ceco",
 "Chile": "cileno",
 "China": "cinese",
 "Chipre": "cipriota",
 "Colombia": "colombiano",
 "Corea del Sur": "sudcoreano",
 "Costa Rica": "costaricano",
 "Costa de Marfil": "ivoriano",
 "Croacia": "croato",
 "Cuba": "cubano",
 "Dinamarca": "danese",
 "Dominica": "della Dominica",
 "Ecuador": "ecuadoriano",
 "Egipto": "egiziano",
 "El Salvador": "salvadoregno",
 "Emiratos Árabes Unidos": "emiratino",
 "Eritrea": "eritreo",
 "Eslovaquia": "slovacco",
 "Eslovenia": "sloveno",
 "España": "spagnolo",
 "Estados Unidos": "statunitense",
 "Estonia": "estone",
 "Etiopía": "etiope",
 "Europa": "europeo",
 "Filipinas": "filippino",
 "Finlandia": "finlandese",
 "Francia": "francese",
 "Georgia": "georgiano",
 "Ghana": "ghanese",
 "Gran Bretaña": "britannico",
 "Grecia": "greco",
 "Guatemala": "guatemalteco",
 "Guinea-Bisáu": "della Guinea-Bissau",
 "Honduras": "honduregno",
 "Hong Kong": "di Hong Kong",
 "Hungría": "ungherese",
 "India": "indiano",
 "Indonesia": "indonesiano",
 "Irlanda": "irlandese",
 "Irán": "iraniano",
 "Islandia": "islandese",
 "Islas Caimán": "delle Isole Cayman",
 "Israel": "israeliano",
 "Italia": "italiano",
 "Jamaica": "giamaicano",
 "Japón": "giapponese",
 "Jordania": "giordano",
 "Kazajistán": "kazako",
 "Kenia": "keniano",
 "Kirguistán": "kirghiso",
 "Kosovo": "kosovaro",
 "Laos": "laotiano",
 "Lesoto": "del Lesotho",
 "Letonia": "lettone",
 "Lituania": "lituano",
 "Luxemburgo": "lussemburghese",
 "Líbano": "libanese",
 "Macao": "di Macao",
 "Macedonia del Norte": "macedone",
 "Malasia": "malese",
 "Malta": "maltese",
 "Marruecos": "marocchino",
 "Mauricio": "mauriziano",
 "Moldavia": "moldavo",
 "Mongolia": "mongolo",
 "Montenegro": "montenegrino",
 "Mundo": "del mondo",
 "México": "messicano",
 "Mónaco": "monegasco",
 "Namibia": "namibiano",
 "Noruega": "norvegese",
 "Nueva Zelanda": "neozelandese",
 "Oceanía": "oceaniano",
 "Panamericano": "panamericano",
 "Panamericanos": "panamericano",
 "Panamá": "panamense",
 "Paraguay": "paraguaiano",
 "Países Bajos": "olandese",
 "Perú": "peruviano",
 "Polonia": "polacco",
 "Portugal": "portoghese",
 "Puerto Rico": "portoricano",
 "República Dominicana": "dominicano",
 "Ruanda": "ruandese",
 "Rumanía": "rumeno",
 "San Martín": "di Sint Maarten",
 "San Vicente y las Granadinas": "di Saint Vincent e Grenadine",
 "Santa Lucía": "di Saint Lucia",
 "Senegal": "senegalese",
 "Serbia": "serbo",
 "Singapur": "singaporiano",
 "Sudáfrica": "sudafricano",
 "Suecia": "svedese",
 "Suiza": "svizzero",
 "Surinam": "surinamese",
 "Tailandia": "thailandese",
 "Trinidad y Tobago": "di Trinidad e Tobago",
 "Turquía": "turco",
 "Túnez": "tunisino",
 "Ucrania": "ucraino",
 "Uruguay": "uruguaiano",
 "Uzbekistán": "uzbeko",
 "Venezuela": "venezuelano",
 "Zimbabue": "zimbabwese",
 "África": "africano"
};
const PLURAL = {
 "asiatico": "asiatici",
 "austriaco": "austriaci",
 "bosniaco": "bosniaci",
 "britannico": "britannici",
 "caraibico": "caraibici",
 "ceco": "cechi",
 "greco": "greci",
 "guatemalteco": "guatemaltechi",
 "kazako": "kazaki",
 "monegasco": "monegaschi",
 "polacco": "polacchi",
 "slovacco": "slovacchi",
 "tedesco": "tedeschi",
 "turco": "turchi"
};
const DISC = { 'línea': 'in linea', CRI: 'a cronometro', 'CRE relevo mixto': 'staffetta mista a cronometro' };
const GEN = { masculino: 'maschile', femenino: 'femminile' };
const JUEGOS = {
 "Asiáticos": "Giochi asiatici",
 "Centroamericanos y del Caribe": "Giochi centramericani e caraibici",
 "Suramericanos": "Giochi sudamericani",
 "del Mediterráneo": "Giochi del Mediterraneo"
};
const EXO = {
 "Algiers": "Algeri",
 "Alta Saboya": "Alta Savoia",
 "Amberes": "Anversa",
 "Antwerp": "Anversa",
 "Argel": "Algeri",
 "Atenas": "Atene",
 "Athens": "Atene",
 "Avignon": "Avignone",
 "Barcelona": "Barcellona",
 "Basel": "Basilea",
 "Beijing": "Pechino",
 "Belgrade": "Belgrado",
 "Belgrado": "Belgrado",
 "Bern": "Berna",
 "Bologna": "Bologna",
 "Bolonia": "Bologna",
 "Bozen / Bolzano": "Bolzano",
 "Bruselas": "Bruxelles",
 "Brussel": "Bruxelles",
 "Brussels": "Bruxelles",
 "Bucarest": "Bucarest",
 "Bucharest": "Bucarest",
 "Burgos (Catedral)": "Burgos (cattedrale)",
 "Burgos (Cathedral)": "Burgos (cattedrale)",
 "Bérgamo": "Bergamo",
 "Cairo": "Il Cairo",
 "Cape Town": "Città del Capo",
 "Ciudad de Guatemala": "Città del Guatemala",
 "Cologne": "Colonia",
 "Colonia": "Colonia",
 "Copenhagen": "Copenaghen",
 "Copenhague": "Copenaghen",
 "Cracovia": "Cracovia",
 "Cracovia (Las Wolski)": "Cracovia (Las Wolski)",
 "Dunkirk": "Dunkerque",
 "Edimburgo": "Edimburgo",
 "Edinburgh": "Edimburgo",
 "El Pireo": "Il Pireo",
 "Florence": "Firenze",
 "Florencia": "Firenze",
 "Gante": "Gand",
 "Geneva": "Ginevra",
 "Genoa": "Genova",
 "Gent": "Gand",
 "Ghent": "Gand",
 "Ginebra": "Ginevra",
 "Guatemala City": "Città del Guatemala",
 "Génova": "Genova",
 "Hamburg": "Amburgo",
 "Hamburgo": "Amburgo",
 "Haute-Savoie": "Alta Savoia",
 "Krakow": "Cracovia",
 "Kraków": "Cracovia",
 "La Haya": "L'Aia",
 "Latsch": "Laces",
 "Latsch / Laces": "Laces",
 "Lausana": "Losanna",
 "Lausanne": "Losanna",
 "Leghorn": "Livorno",
 "Leuven": "Lovanio",
 "Lieja": "Liegi",
 "Lisboa": "Lisbona",
 "Lisbon": "Lisbona",
 "Liubliana": "Lubiana",
 "Liège": "Liegi",
 "Ljubljana": "Lubiana",
 "London": "Londra",
 "Londres": "Londra",
 "Lovaina": "Lovanio",
 "Lucerne": "Lucerna",
 "Luxembourg": "Lussemburgo",
 "Luxemburgo": "Lussemburgo",
 "Luzern": "Lucerna",
 "Lyon": "Lione",
 "Mantua": "Mantova",
 "Marseille": "Marsiglia",
 "Marsella": "Marsiglia",
 "Mexico City": "Città del Messico",
 "Milan": "Milano",
 "Milán": "Milano",
 "Moscow": "Mosca",
 "Munich": "Monaco di Baviera",
 "Mur de Huy": "Muro di Huy",
 "Muro de Huy": "Muro di Huy",
 "Múnich": "Monaco di Baviera",
 "Naples": "Napoli",
 "Napoli": "Napoli",
 "New York City": "New York",
 "Nice": "Nizza",
 "Nijmegen": "Nimega",
 "Nimega": "Nimega",
 "Niza": "Nizza",
 "Nueva York": "New York",
 "Nápoles": "Napoli",
 "Oran": "Orano",
 "Orán": "Orano",
 "Padua": "Padova",
 "Paris": "Parigi",
 "París": "Parigi",
 "Pavía": "Pavia",
 "Piraeus": "Il Pireo",
 "Praga": "Praga",
 "Prague": "Praga",
 "Rhodes": "Rodi",
 "Rodas": "Rodi",
 "Roma": "Roma",
 "Rome": "Roma",
 "Rávena": "Ravenna",
 "San Remo": "Sanremo",
 "Sevilla": "Siviglia",
 "Seville": "Siviglia",
 "Sicily": "Sicilia",
 "Siracusa": "Siracusa",
 "Strasbourg": "Strasburgo",
 "Syracuse": "Siracusa",
 "Tallín": "Tallinn",
 "Tangier": "Tangeri",
 "Tesalónica": "Salonicco",
 "The Hague": "L'Aia",
 "Thessaloniki": "Salonicco",
 "Tunis": "Tunisi",
 "Turin": "Torino",
 "Turin (Superga)": "Torino (Superga)",
 "Turín": "Torino",
 "Turín (Superga)": "Torino (Superga)",
 "Varsovia": "Varsavia",
 "Venecia": "Venezia",
 "Venice": "Venezia",
 "Viena": "Vienna",
 "Vienna": "Vienna",
 "Warsaw": "Varsavia",
 "Zaragoza": "Saragozza",
 "Zurich": "Zurigo",
 "Zürich": "Zurigo"
};
const DETALLE = {
 "Campos Elíseos": "Champs-Élysées",
 "Champs-Élysées": "Champs-Élysées",
 "George Washington Bridge": "ponte George Washington",
 "Pirita Velodrome": "velodromo di Pirita",
 "Puente George Washington": "ponte George Washington",
 "Velódromo Pirita": "velodromo di Pirita"
};

class SinEntrada extends Error {}
const adj = clave => {
  if (!(clave in ADJ)) throw new SinEntrada(clave);
  return ADJ[clave];
};
const plural = a => {
  if (a.includes(' ')) return a;
  if (a in PLURAL) return PLURAL[a];
  return /[oea]$/.test(a) ? a.slice(0, -1) + 'i' : a;
};
const u23 = s => (s ? ' Under 23' : '');

export function nombreItaliano(name) {
  let m = name.match(/^Campeonato (?:de |del )?(.+?) (línea|CRI|CRE relevo mixto)( sub23)?(?: (masculino|femenino))?$/);
  if (m) return `Campionato ${adj(m[1])} ${DISC[m[2]]}${u23(m[3])}${m[4] ? ' ' + GEN[m[4]] : ''}`;
  m = name.match(/^Campeonatos (?:de |del )?(.+?)( sub23)?$/);
  if (m) return `Campionati ${plural(adj(m[1]))}${u23(m[2])}`;
  m = name.match(/^Juegos (.+?) (línea|CRI) (masculino|femenino)$/);
  if (m && JUEGOS[m[1]]) return `${JUEGOS[m[1]]} ${DISC[m[2]]} ${GEN[m[3]]}`;
  return null;
}

function lugar(v) {
  if (!v) return null;
  v = v.trim();
  if (v in EXO) return EXO[v];
  const m = v.match(/^(.+?) \((.+)\)$/);
  if (!m) return null;
  const cab = EXO[m[1]] ?? m[1];
  const det = DETALLE[m[2]] ?? EXO[m[2]] ?? m[2];
  return cab === m[1] && det === m[2] ? null : `${cab} (${det})`;
}

// El castellano manda cuando castellano e inglés difieren: un inglés mal
// traducido (Save → Seville) no debe convertirse en exónimo.
export function lugarItaliano(es, en) {
  const base = en || es;
  const it = es && en && es !== en ? lugar(es) : lugar(base);
  return it && it !== base ? it : null;
}

const args = process.argv.slice(2);
const year = Number(args[args.indexOf('--year') + 1]);
const aplicar = args.includes('--aplicar');
const revisar = args.includes('--revisar');
if (!Number.isInteger(year) || args.indexOf('--year') < 0) {
  console.error('Uso: node scripts/nombres-italiano/rellenar.mjs --year AAAA [--aplicar | --revisar]');
  process.exit(1);
}

await withClient(async client => {
  const carreras = (await client.query(
    'select id, name, "nameEn", "nameIt" from public.races where year = $1', [year])).rows;
  const jornadas = (await client.query(
    `select d.id, d."startLocation" s, d."startLocationEn" se, d."startLocationIt" si,
            d."finishLocation" f, d."finishLocationEn" fe, d."finishLocationIt" fi
       from public.race_days d join public.races r on r.id = d."raceId" where r.year = $1`, [year])).rows;
  const nombres = [], lugares = [], avisos = new Set(), diferencias = [];
  for (const c of carreras) {
    let it = null;
    try { it = nombreItaliano(c.name); } catch (e) { if (e instanceof SinEntrada) avisos.add(`País sin adjetivo: ${e.message} (${c.name})`); else throw e; }
    if (!it || it === c.nameEn) continue;
    if (revisar) { if (c.nameIt !== it) diferencias.push(`${c.name}: cargado ${c.nameIt} / regla ${it}`); continue; }
    if (!c.nameIt) nombres.push({ id: c.id, nameIt: it, name: c.name });
  }
  for (const d of jornadas) {
    const si = lugarItaliano(d.s, d.se), fi = lugarItaliano(d.f, d.fe);
    if (revisar) {
      if ((d.si ?? null) !== si || (d.fi ?? null) !== fi) diferencias.push(`${d.s} → ${d.f}: cargado ${d.si} / ${d.fi}, regla ${si} / ${fi}`);
      continue;
    }
    const fila = { id: d.id };
    if (si && !d.si) fila.startLocationIt = si;
    if (fi && !d.fi) fila.finishLocationIt = fi;
    if (Object.keys(fila).length > 1) lugares.push({ ...fila, de: `${d.s} → ${d.f ?? ''}` });
  }
  for (const a of avisos) console.log('AVISO', a);
  if (revisar) {
    console.log(diferencias.length ? diferencias.join('\n') : 'Sin diferencias con la regla.');
    return;
  }
  for (const n of nombres) console.log(`nameIt  ${n.name} → ${n.nameIt}`);
  for (const l of lugares) console.log(`lugarIt ${l.de} → ${l.startLocationIt ?? '-'} / ${l.finishLocationIt ?? '-'}`);
  console.log(`${nombres.length} carreras y ${lugares.length} jornadas por rellenar en ${year}.`);
  if (!aplicar || (!nombres.length && !lugares.length)) return;
  await client.query('begin');
  for (const n of nombres) await client.query('update public.races set "nameIt" = $2 where id = $1 and "nameIt" is null', [n.id, n.nameIt]);
  for (const l of lugares) {
    await client.query(
      `update public.race_days set "startLocationIt" = coalesce("startLocationIt", $2), "finishLocationIt" = coalesce("finishLocationIt", $3) where id = $1`,
      [l.id, l.startLocationIt ?? null, l.finishLocationIt ?? null]);
  }
  await client.query('commit');
  console.log('Escrito.');
});
