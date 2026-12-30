// Carga las variables del .env del checkout principal, sin imprimirlas. Las
// variables ya presentes en el entorno prevalecen.
// AGENT_DATABASE_URL es la credencial del rol acotado cc_agent, la de las
// herramientas de agentes; DATABASE_URL, la administradora (postgres), solo
// para migraciones y aprovisionamiento.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_REPO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function mainCheckoutEnvPath(cwd) {
  const explicit = cwd !== undefined;
  const dir = explicit ? cwd : process.cwd();
  const git = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: dir, encoding: 'utf8' });
  if (git.status === 0) return resolve(dirname(git.stdout.trim()), '.env');
  const direct = resolve(dir, '.env');
  if (explicit || existsSync(direct)) return direct;
  const fallbackGit = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: SCRIPT_REPO_DIR, encoding: 'utf8' });
  if (fallbackGit.status === 0) return resolve(dirname(fallbackGit.stdout.trim()), '.env');
  return resolve(SCRIPT_REPO_DIR, '.env');
}

function parseEnv(text) {
  const values = {};
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

export function loadEnv(path = mainCheckoutEnvPath()) {
  if (!existsSync(path)) return;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// Límites de los clientes pg de los procesos programados del VPS. Un reinicio de la base puede
// dejar el socket medio abierto, sin FIN ni RST, y el cliente esperaría hasta el límite de
// systemd. Con la consulta ya confirmada, keepalive corta en unos 40 s: 30 s de inactividad y
// 10 sondas de 1 s, fijadas por libuv. Con datos sin confirmar el núcleo no envía sondas y corta
// query_timeout. withUrl no los aplica: lo usan migraciones y sql.mjs, que pueden tardar más.
export const PG_CONNECTION_LIMITS = { keepAlive: true, keepAliveInitialDelayMillis: 30000, connectionTimeoutMillis: 15000, query_timeout: 300000 };

// TLS de toda conexión a Supabase: verifica la cadena contra la CA raíz pública de Supabase, que
// no está en el almacén de Node, y el nombre del servidor. Sin `ssl`, pg conecta sin cifrar.
// Solo una base local va sin TLS; se decide por el host, no por el texto de la URL.
const SUPABASE_CA = new URL('../../deploy/uci-catalog-vps/supabase-ca.crt', import.meta.url);
export function postgresSsl(url) {
  if (['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) return undefined;
  return { ca: readFileSync(SUPABASE_CA, 'utf8'), rejectUnauthorized: true };
}

// Conexión de los scripts que también corren en el VPS: AGENT_DATABASE_URL
// (cc_agent) en la máquina local; en el VPS no existe y se usa DATABASE_URL
// del rol worker.
export function databaseUrl(source = process.env) {
  return source.AGENT_DATABASE_URL || source.DATABASE_URL;
}

export async function withClient(callback, { variables = ['AGENT_DATABASE_URL'] } = {}) {
  loadEnv();
  const url = variables.map(name => process.env[name]).find(Boolean);
  if (!url) {
    const hint = variables.includes('AGENT_DATABASE_URL') ? ' Aprovisionarla con node scripts/db/provision-agent-role.mjs (docs/runbooks/rol-agentes.md).' : '';
    throw new Error(`Falta ${variables.join(' o ')} en el entorno o en el .env del checkout principal.${hint}`);
  }
  return withUrl(url, callback);
}

export async function withUrl(url, callback) {
  const { default: pg } = await import('pg');
  // `date` como texto YYYY-MM-DD: el parser por defecto lo convierte a medianoche
  // local y el JSON lo desplaza un día al este de UTC.
  pg.types.setTypeParser(1082, value => value);
  const client = new pg.Client({
    connectionString: url,
    ssl: postgresSsl(url),
  });
  await client.connect();
  try { return await callback(client); } finally { await client.end(); }
}
