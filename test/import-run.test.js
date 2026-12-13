import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importCpu } from '../src/pipelines/proxmox-cpu.js';

const data = Buffer.from(
  'host,_time,_value,object,_field,_measurement\n' +
    'node-a,2025-01-06T00:05:00Z,0.5,nodes,cpu,cpustat'
);

test('a dry run validates the same input without opening an audit run', async () => {
  const result = await importCpu('sample.csv', { read: async () => data });
  assert.equal(result.mode, 'dry-run');
  assert.equal(result.rows, 1);
  assert.equal(result.ImportRunId, undefined);
});

test('the database decides if an attempt is a retry and preserves the full run ID', async () => {
  const id = '9007199254740993';
  const calls = [];
  const store = {
    async start(file) {
      calls.push(file);
      return id;
    },
    async complete(runId, batch) {
      calls.push(runId, batch.observations.length);
      return { Status: 'Skipped', RowsImported: '0' };
    }
  };
  const read = async () => {
    calls.push('read');
    return data;
  };
  const result = await importCpu('incoming/cpu.csv', { store, read });
  assert.deepEqual(calls, ['cpu.csv', 'read', id, 1]);
  assert.equal(result.Status, 'Skipped');
  assert.equal(result.RowsImported, '0');
});

test('one bad row fails the whole run before a write is attempted', async () => {
  const events = [];
  const store = {
    start: async () => '42',
    complete: async () => events.push('unexpected write'),
    fail: async (id, failure) => events.push([id, failure.rowsRead, failure.rowsRejected])
  };
  const read = async () => Buffer.from(data.toString().replace('0.5,', '1.5,'));
  await assert.rejects(importCpu('cpu.csv', { store, read }), /invalid CPU fraction/);
  assert.deepEqual(events, [['42', 1, 1]]);
});

test('an audit failure still reports the original read error and the run to reconcile', async () => {
  const original = new Error('unreadable source');
  const messages = [];
  const store = {
    start: async () => '77',
    fail: async () => {
      throw new Error('SQL unavailable');
    }
  };
  const read = async () => {
    throw original;
  };
  const report = (message) => messages.push(message);
  await assert.rejects(
    importCpu('cpu.csv', { store, read, report }),
    (error) => error === original
  );
  assert.match(messages.at(-1), /Could not record failure.*77/);
});
