// Colores de cima, sprint y bonificación del perfil según la carrera.
//
// Tabla única. Cada tema es una fila: `cima` (relleno del icono de puerto),
// `sprint` (sprint intermedio) y `bonus` (bonificación), con el color de la
// letra de cada uno cuando no es blanco (`sprintText`, `bonusText`). Ningún
// otro archivo repite estos colores salvo `indicatorColor` y `SPRINT_META` de
// `elevation-profile.js`, que los leen de esta tabla.
//
// Criterio (Dani, 2026-12-12): la referencia es el color de las clasificaciones
// de cada prueba, el maillot de la montaña para la cima y el de los puntos o
// sprints para el sprint. Se ajusta el tono, no el color, cuando la letra no
// llega a 4,5 a 1 sobre el relleno o el icono se confunde con la silueta (la
// silueta es el color de la carrera). La bonificación no tiene maillot en
// ninguna prueba: usa ámbar con letra negra. Estudio completo, fuentes y
// casos pendientes: docs/plans/perfiles-colores-worldtour.md.
//
// Contraste: la letra del icono supera 4,5 a 1 sobre el relleno de cada tema.

const AMBAR = '#f9ab00';

export const PROFILE_THEMES = {
  // Tour de Francia, Tour Femmes y París-Niza: lunares rojos y maillot verde.
  // Es el tema por defecto (el resto de carreras y las no listadas abajo).
  tour:         { cima: '#c53030', sprint: '#0b7a45', bonus: AMBAR, bonusText: '#000' },
  // Giro: maglia azzurra y ciclamino. El ciclamino oficial (#a2368a) se
  // confunde con el magenta de la carrera; se usa un tono más violeta.
  giro:         { cima: '#0b5fa5', sprint: '#8a2f9a', bonus: AMBAR, bonusText: '#000' },
  // Giro Women: la clasificación de puntos es la maglia rossa, no el ciclamino.
  giro_f:       { cima: '#0b5fa5', sprint: '#b4182c', bonus: AMBAR, bonusText: '#000' },
  // La Vuelta, Vuelta Femenina y Auvernia-Ródano-Alpes: lunares azules y
  // maillot verde. También sirve de respaldo (Itzulia, Guangxi) cuando el rojo
  // de montaña se confunde con la silueta roja o el maillot no está verificado.
  vuelta:       { cima: '#0b5fa5', sprint: '#0b7a45', bonus: AMBAR, bonusText: '#000' },
  // Tirreno-Adriático: la montaña es la maglia verde y los puntos el ciclamino.
  tirreno:      { cima: '#0b7a45', sprint: '#8a2f9a', bonus: AMBAR, bonusText: '#000' },
  // Volta a Catalunya: maillots blancos con rayas rojas (montaña) y azules (puntos).
  catalunya:    { cima: '#c53030', sprint: '#0b5fa5', bonus: AMBAR, bonusText: '#000' },
  // Tour de Romandía y Romandía Féminin: lunares azules y maillot naranja de
  // puntos. El azul es más oscuro para separarse del azul de la carrera femenina.
  romandia:     { cima: '#0a4f94', sprint: '#e97a00', sprintText: '#000', bonus: AMBAR, bonusText: '#000' },
  // Tour de Suiza (hombres y mujeres) y Tour Down Under (hombres y mujeres):
  // montaña verde con lunares y puntos azules.
  suiza:        { cima: '#0b7a45', sprint: '#0b5fa5', bonus: AMBAR, bonusText: '#000' },
  // Tour de Gran Bretaña Femenino: montaña azul y puntos rojos.
  gran_bretana: { cima: '#0b5fa5', sprint: '#c53030', bonus: AMBAR, bonusText: '#000' },
  // UAE Tour y UAE Tour Women: sin maillot de montaña (azul de respaldo, el
  // rojo se confundiría con la silueta) y maillot negro de sprints intermedios,
  // en grafito para que se distinga del fondo oscuro.
  uae:          { cima: '#0b5fa5', sprint: '#5b6472', bonus: AMBAR, bonusText: '#000' },
  // Renewi Tour: sin maillot de montaña (rojo de respaldo) y puntos turquesa.
  renewi:       { cima: '#c53030', sprint: '#007c7c', bonus: AMBAR, bonusText: '#000' },
  // Tour de Polonia: lunares azules; el maillot de puntos es blanco y no sirve
  // de relleno, así que el sprint usa el verde por defecto.
  polonia:      { cima: '#0b5fa5', sprint: '#0b7a45', bonus: AMBAR, bonusText: '#000' },
};

// Carreras con tema propio, por slug (español o inglés). Las pruebas femeninas
// llevan el mismo tema que la masculina salvo cuando su maillot es otro
// (Giro Women, Gran Bretaña). El resto usa `tour`. El orden importa: la
// variante femenina va antes que el prefijo masculino.
const THEME_BY_SLUG = [
  [/^giro-d(e-)?italia-(femenino|women)/, 'giro_f'],
  [/^giro-d(e-)?italia/, 'giro'],
  [/^la-vuelta/, 'vuelta'],
  [/^tour-auvernia-rodano-alpes|^tour-auvergne-rhone-alpes|dauphine/, 'vuelta'],
  [/^itzulia/, 'vuelta'],
  [/^tour-de-guangxi/, 'vuelta'],
  [/^tirreno-adriatico/, 'tirreno'],
  [/^volta-a-catalunya/, 'catalunya'],
  [/^tour-de-(romandia|romandie)/, 'romandia'],
  [/^(vuelta-a-suiza|tour-de-suisse|tour-down-under)/, 'suiza'],
  [/^(vuelta-a-gran-bretana-femenina|tour-of-britain-women)/, 'gran_bretana'],
  [/^uae-tour/, 'uae'],
  [/^(tour-del-benelux|renewi-tour)/, 'renewi'],
  [/^(vuelta-a-polonia|tour-de-pologne)/, 'polonia'],
];

// Admite la carrera o una jornada (el slug de la jornada empieza por el de la
// carrera), en español o en inglés.
export function profileThemeName(raceOrDay) {
  for (const slug of [raceOrDay?.slug, raceOrDay?.slugEn]) {
    for (const [pattern, name] of THEME_BY_SLUG) if (pattern.test(String(slug || ''))) return name;
  }
  return 'tour';
}

export function profileTheme(nameOrRace) {
  const name = typeof nameOrRace === 'string' ? nameOrRace : profileThemeName(nameOrRace);
  return PROFILE_THEMES[name] || PROFILE_THEMES.tour;
}
