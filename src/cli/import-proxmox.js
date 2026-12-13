import { parseArgs } from 'node:util';
import sql from 'mssql';
import { ingestionStore } from '../database/ingestion.js';
import { importCpu } from '../pipelines/proxmox-cpu.js';

const DEFAULT_SQL_PORT = 1433;
const MAX_TCP_PORT = 65_535;
const REQUEST_TIMEOUT_MS = 120_000;
const DEFAULT_DATABASE = 'HomeLabMLOps';

/**
 * Read configuration only for a live import. A shell or CI runner can supply
 * all settings directly. Node leaves those values in place when loading .env.
 * @throws {Error} For an unreadable config file or missing connection settings.
 */
function connectionConfig() {
  try {
    process.loadEnvFile('.env');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const env = process.env;
  for (const name of ['SQL_SERVER', 'SQL_USER', 'SQL_PASSWORD']) {
    if (!env[name]) throw new Error('Missing ' + name);
  }
  const port = Number(env.SQL_PORT || DEFAULT_SQL_PORT);
  if (!Number.isInteger(port) || port < 1 || port > MAX_TCP_PORT) {
    throw new Error('Invalid SQL_PORT');
  }

  return {
    server: env.SQL_SERVER,
    port,
    database: env.SQL_DATABASE || DEFAULT_DATABASE,
    user: env.SQL_USER,
    password: env.SQL_PASSWORD,
    requestTimeout: REQUEST_TIMEOUT_MS,
    options: {
      encrypt: true,
      trustServerCertificate: env.SQL_TRUST_CERT === 'true',
      // datetime2 carries no time zone. A local conversion would move the
      // same observation to a different key on a machine in another zone.
      useUTC: true
    }
  };
}

/** Keep stdout machine-readable. Progress and diagnostics go to stderr. */
async function main() {
  const { values, positionals } = parseArgs({
    options: { 'dry-run': { type: 'boolean' } },
    allowPositionals: true
  });
  if (positionals.length !== 1) {
    throw new Error('Usage: npm run import:proxmox -- [--dry-run] <csv>');
  }

  let pool;
  try {
    if (!values['dry-run']) {
      pool = new sql.ConnectionPool(connectionConfig());
      pool.on('error', (error) => console.error('Pool error:', error.message));
      await pool.connect();
    }

    const result = await importCpu(positionals[0], {
      store: pool ? ingestionStore(pool) : undefined,
      report: (message) => console.error(message)
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    if (pool) await pool.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
