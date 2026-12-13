import sql from 'mssql';
import { DATASET_NAME, HOST_LENGTH } from '../core/proxmox-cpu.js';

const SHA256_BYTES = 32;
const DATASET_NAME_LENGTH = 128;
const DESCRIPTION_LENGTH = 1_000;
const SOURCE_TYPE_LENGTH = 32;
const SOURCE_REFERENCE_LENGTH = 2_048;

/**
 * Map validated observations into the SQL table-valued parameter (TVP).
 * SQL binds these values by position. Keep the order, lengths and precision
 * aligned with proxmox/Types/CpuUtilizationInput.sql when the schema changes.
 */
function cpuTable(observations) {
  const table = new sql.Table('proxmox.CpuUtilizationInput');
  table.columns.add('Host', sql.VarChar(HOST_LENGTH), { nullable: false });
  table.columns.add('ObservedAtUtc', sql.DateTime2(3), { nullable: false });
  table.columns.add('CpuUtilization', sql.Float, { nullable: false });
  for (const { host, observedAtMs, cpu } of observations) {
    table.rows.add(host, new Date(observedAtMs), cpu);
  }
  return table;
}

/**
 * Bind the three import operations to an open pool owned by the caller.
 * Each procedure runs in autocommit mode. An outer transaction would roll
 * back the audit row along with a rejected batch.
 * @param {import('mssql').ConnectionPool} pool
 */
export function ingestionStore(pool) {
  return {
    async start(filename) {
      const dataset = await pool
        .request()
        .input('Name', sql.NVarChar(DATASET_NAME_LENGTH), DATASET_NAME)
        .input(
          'Description',
          sql.NVarChar(DESCRIPTION_LENGTH),
          'Proxmox node CPU fractions, five-minute means'
        )
        .execute('data.RegisterDataset');

      const started = await pool
        .request()
        .input('DatasetId', sql.Int, dataset.recordset[0].DatasetId)
        .input('SourceType', sql.VarChar(SOURCE_TYPE_LENGTH), 'CSV')
        .input('SourceReference', sql.NVarChar(SOURCE_REFERENCE_LENGTH), filename)
        .execute('ops.StartImportRun');

      // Preserve the driver's bigint representation. Number can lose precision.
      return started.recordset[0].ImportRunId;
    },

    async complete(runId, { observations, summary }) {
      const result = await pool
        .request()
        .input('ImportRunId', sql.BigInt, runId)
        .input('ContentHash', sql.VarBinary(SHA256_BYTES), Buffer.from(summary.sha256, 'hex'))
        .input('Rows', cpuTable(observations))
        .execute('proxmox.ImportCpuUtilization');
      return result.recordset[0];
    },

    async fail(runId, { message, rowsRead, rowsRejected }) {
      await pool
        .request()
        .input('ImportRunId', sql.BigInt, runId)
        .input('ErrorMessage', sql.NVarChar(sql.MAX), message)
        .input('RowsRead', sql.BigInt, rowsRead)
        .input('RowsRejected', sql.BigInt, rowsRejected)
        .execute('ops.FailImportRun');
    }
  };
}
