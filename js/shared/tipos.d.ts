// Tipos de js/shared/ para `npm run tipos`. Solo los lee el corrector: ni el
// navegador ni el empaquetado cargan este archivo. Cada interfaz declara las
// columnas que leen estos módulos; una que falte aquí da aviso, y se añade.

/** Fila de `races`. */
interface Race {
  id?: string;
  slug?: string | null;
  slugEn?: string | null;
  name?: string | null;
  nameEn?: string | null;
  year?: number | null;
  gender?: string | null;
  uciCategory?: string | null;
  raceFormat?: string | null;
  countryCode?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isCancelled?: boolean | null;
  hideFlag?: boolean | null;
  logoUrl?: string | null;
  colorHex?: string | null;
  websiteUrl?: string | null;
  startlistImportedAt?: string | null;
  startlistProvisional?: boolean | null;
}

/** Fila de `race_days`, con las marcas que añaden las páginas (`_`). */
interface RaceDay {
  id?: string;
  raceId?: string;
  slug?: string | null;
  slugEn?: string | null;
  dateKey?: string | null;
  stageNumber?: number | null;
  stageSuffix?: string | null;
  /** Doble sector: «A» o «B» (services/races.js, stageSiblings). */
  _stageSuffix?: string | null;
  /** Aún sin resultados: fila sin enlace en la lista de etapas. */
  _disabled?: boolean;
  isRestDay?: boolean | null;
  isCancelledDay?: boolean | null;
  countryCode?: string | null;
  primaryType?: string | null;
  secondaryType?: string | null;
  startLocation?: string | null;
  startLocationEn?: string | null;
  finishLocation?: string | null;
  finishLocationEn?: string | null;
  distanceKm?: number | null;
  elevationProfile?: { elevationGain?: number | null } | null;
  startOrderImportedAt?: string | null;
  profileNotViewable?: boolean | null;
  routeGpxUrl?: string | null;
}

/** Fila de `assets`: un documento de la jornada o de la carrera. */
interface Asset {
  type: string;
  url?: string | null;
  filePath?: string | null;
}

/** Fila de `broadcasts`. */
interface Broadcast {
  country?: string | null;
}

/** Equipo con el que se empareja un nombre. */
interface Team {
  name?: string | null;
  nameAliases?: string | null;
}

type Lang = 'es' | 'en';

/** js/config.js, un script clásico anterior a los módulos. */
declare const CONFIG: { basePath: string; gaId: string; webOrigin: string; enDomain: string };

interface Window {
  EN_DOMAIN?: string;
  ccAnnounce(message: string): void;
  openAssetModal(url: string, label: string): void;
  closeAssetModal(): void;
}

interface Element {
  /** Retira las flechas de una tira (scroll-rail.js). */
  _ccRailCleanup?: () => void;
}
