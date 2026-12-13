import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';

export const DATASET_NAME = 'proxmox-cpu-utilization';
export const HOST_LENGTH = 64;

const WINDOW_MS = 5 * 60 * 1_000;
const COLUMNS = ['_measurement', '_field', 'object', 'host', '_time', '_value'];
const HOST = /^[a-z0-9][a-z0-9.-]*$/;
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const UTC_TIMESTAMP = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d{1,9})?Z$/;

/**
 * Counts describe the entire rejected batch, even when the first error occurred
 * near the start. They let the audit log distinguish bad rows from a failed load.
 */
export class BatchError extends Error {
  constructor(message, rowsRead = 0, rowsRejected = 0) {
    super(message);
    this.name = 'BatchError';
    this.rowsRead = rowsRead;
    this.rowsRejected = rowsRejected;
  }
}

/**
 * InfluxDB can send nanoseconds. SQL datetime2(3) and JavaScript Date share
 * millisecond precision. Use that precision for both storage and duplicate keys.
 * Comparing whole seconds also catches calendar dates Date.parse rolls forward.
 */
function parseUtc(value) {
  const match = UTC_TIMESTAMP.exec(value);
  if (!match || value.startsWith('0000-')) return null;

  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return null;

  const normalized = new Date(milliseconds).toISOString();
  return normalized.startsWith(match[1] + '.') ? milliseconds : null;
}

/** Return one observation or a short explanation safe to include in an audit row. */
function decodeRow([measurement, field, object, host, time, value]) {
  if (measurement !== 'cpustat' || field !== 'cpu' || object !== 'nodes') {
    return { error: 'unexpected series' };
  }
  if (host.length > HOST_LENGTH || !HOST.test(host)) {
    return { error: 'invalid host' };
  }

  const observedAtMs = parseUtc(time);
  if (observedAtMs === null) return { error: 'invalid UTC timestamp' };

  // Number('') is zero. A missing measurement must never become an idle CPU.
  const cpu = Number(value);
  if (!DECIMAL.test(value) || !Number.isFinite(cpu) || cpu < 0 || cpu > 1) {
    return { error: 'invalid CPU fraction' };
  }
  return { host, observedAtMs, cpu };
}

/**
 * Decode one complete annotated InfluxDB export in memory.
 * @param {Buffer} bytes Original file bytes, including the source line endings.
 * @returns {{observations: Array<{host: string, observedAtMs: number, cpu: number}>,
 *   summary: {sha256: string, rows: number, hosts: Object<string, number>, offGrid: number}}}
 * @throws {BatchError} If the file cannot be imported as a complete snapshot.
 */
export function prepareBatch(bytes) {
  let records;
  try {
    records = parse(bytes, {
      bom: true,
      comment: '#',
      comment_no_infix: true,
      skip_empty_lines: true,
      trim: true
    });
  } catch (error) {
    // A malformed CSV can contain arbitrary field data in its parser error.
    // Preserve a line number for diagnosis without copying the row into SQL.
    const location = Number.isInteger(error.lines) ? ' near line ' + error.lines : '';
    throw new BatchError('Malformed CSV' + location);
  }

  const header = records.shift();
  if (!header || COLUMNS.some((key) => header.filter((name) => name === key).length !== 1)) {
    throw new BatchError('Expected exactly one of each CSV column: ' + COLUMNS.join(', '));
  }

  const indexes = COLUMNS.map((key) => header.indexOf(key));
  const seen = new Set();
  const hosts = new Map();
  const observations = [];
  let rows = 0;
  let rejected = 0;
  let offGrid = 0;
  let firstError;

  for (const record of records) {
    // Some multi-table exports repeat the header between hosts.
    if (record.every((value, index) => value === header[index])) continue;
    rows++;

    const observation = decodeRow(indexes.map((index) => record[index]));
    const { host, observedAtMs } = observation;
    const key = host + '|' + observedAtMs;
    const reason =
      observation.error || (seen.has(key) && 'duplicate host/time at millisecond precision');

    if (reason) {
      rejected++;
      firstError ??= 'Data record ' + rows + ': ' + reason;
      continue;
    }

    seen.add(key);
    // A query can end mid-window. Keep the observation for reproducibility.
    // A later profiling step decides which windows are suitable for training.
    if (observedAtMs % WINDOW_MS !== 0) offGrid++;
    hosts.set(host, (hosts.get(host) ?? 0) + 1);
    observations.push(observation);
  }

  if (rejected) throw new BatchError(firstError + '. Invalid rows: ' + rejected, rows, rejected);
  if (!rows) throw new BatchError('No observations found');

  // File identity includes annotations and line endings. Hashing normalized
  // observations instead would change which exports SQL treats as retries.
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return { observations, summary: { sha256, rows, hosts: Object.fromEntries(hosts), offGrid } };
}
