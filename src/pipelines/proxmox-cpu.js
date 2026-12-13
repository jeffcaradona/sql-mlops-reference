import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { BatchError, prepareBatch } from '../core/proxmox-cpu.js';

/**
 * Coordinate a single attempt. Omit the store for a dry run.
 * The CLI supplies the live store and progress output. Tests can supply
 * in-memory operations and observe the order of calls without SQL Server.
 *
 * @param {string} path Path to one annotated CSV.
 * @param {object} [options]
 * @param {ReturnType<import('../database/ingestion.js').ingestionStore>} [options.store]
 * @param {(path: string) => Promise<Buffer>} [options.read]
 * @param {(message: string) => void} [options.report]
 * @returns {Promise<object>} File summary plus dry-run mode or SQL audit fields.
 * @throws {Error} Preserves the original error if recording the failure also fails.
 */
export async function importCpu(path, { store, read = readFile, report = () => {} } = {}) {
  // Start before opening the file so a missing export leaves an audit trail.
  // Only the filename belongs in the shared database.
  const runId = store ? await store.start(basename(path)) : undefined;
  let rowsRead = 0;
  try {
    if (store) report('ImportRunId: ' + runId);
    const batch = prepareBatch(await read(path));
    rowsRead = batch.summary.rows;
    if (!store) return { mode: 'dry-run', ...batch.summary };

    const result = await store.complete(runId, batch);
    return { ...batch.summary, ...result };
  } catch (error) {
    if (store) {
      // A response can be lost after SQL commits. FailImportRun only changes
      // Running attempts, so this call cannot undo a recorded success.
      const validation = error instanceof BatchError;
      try {
        await store.fail(runId, {
          message: validation ? error.message : 'Import failed. See the client log for details.',
          rowsRead: validation ? error.rowsRead : rowsRead,
          rowsRejected: validation ? error.rowsRejected : 0
        });
      } catch {
        report('Could not record failure. Check ops.ImportRun for run ' + runId);
      }
    }
    throw error;
  }
}
