import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ingestionStore } from '../src/database/ingestion.js';

// Capture the parameter objects just before the driver would send them.
// This exercises the real TVP builder without claiming that SQL executed.
test('the SQL adapter binds binary SHA-256 and UTC values in the declared TVP order', async () => {
  const parameters = new Map();
  const request = {
    input(name, ...args) {
      parameters.set(name, args.at(-1));
      return this;
    },
    async execute(procedure) {
      assert.equal(procedure, 'proxmox.ImportCpuUtilization');
      return { recordset: [{ Status: 'Completed' }] };
    }
  };
  const store = ingestionStore({ request: () => request });
  const time = '2025-01-06T00:05:00.123Z';
  const sha256 = 'ab'.repeat(32);
  const result = await store.complete('17', {
    summary: { sha256 },
    observations: [{ host: 'node-a', observedAtMs: Date.parse(time), cpu: 0.25 }]
  });
  assert.equal(result.Status, 'Completed');
  assert.equal(parameters.get('ImportRunId'), '17');
  assert.deepEqual(parameters.get('ContentHash'), Buffer.alloc(32, 0xab));
  const table = parameters.get('Rows');
  assert.deepEqual(
    table.columns.map((column) => column.name),
    ['Host', 'ObservedAtUtc', 'CpuUtilization']
  );
  assert.deepEqual(table.rows[0], ['node-a', new Date(time), 0.25]);
});
