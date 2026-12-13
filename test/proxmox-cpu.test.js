import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BatchError, prepareBatch } from '../src/core/proxmox-cpu.js';

const header = '_measurement,_field,object,host,_time,_value';
const time = '2025-01-06T00:05:00Z';
const row = (cpu, at = time) => ['cpustat', 'cpu', 'nodes', 'node-a', at, cpu].join(',');
const csv = (...rows) => Buffer.from([header, ...rows].join('\n'));

test('the documented fixture keeps its byte identity and host counts', () => {
  const data = readFileSync(new URL('../examples/proxmox-cpu/synthetic.csv', import.meta.url));
  assert.deepEqual(prepareBatch(data).summary, {
    sha256: 'e97e05e48be4d9a2707105dfd5bff2580e07697b78a08815c0322981a9f55372',
    rows: 48,
    hosts: { 'node-a': 24, 'node-b': 24 },
    offGrid: 0
  });
});

test('headers can repeat and columns can move without mixing up the host and value', () => {
  const columns = 'host,_time,_value,object,_field,_measurement';
  const data = Buffer.from(
    [
      '#group,false,true,true,false,false,false',
      columns,
      'a,' + time + ',0,nodes,cpu,cpustat',
      columns,
      'b,' + time + ',1,nodes,cpu,cpustat'
    ].join('\n')
  );
  assert.deepEqual(prepareBatch(data).observations, [
    { host: 'a', observedAtMs: Date.parse(time), cpu: 0 },
    { host: 'b', observedAtMs: Date.parse(time), cpu: 1 }
  ]);
});

test('a partial window is retained and counted without rounding to the grid', () => {
  const at = '2025-01-06T00:06:40.939074096Z';
  const batch = prepareBatch(csv(row('2e-2', at)));
  assert.equal(batch.summary.offGrid, 1);
  assert.equal(batch.observations[0].observedAtMs, Date.parse('2025-01-06T00:06:40.939Z'));
  assert.equal(batch.observations[0].cpu, 0.02);
});

test('timestamps that collapse onto the same SQL key reject the batch', () => {
  const a = row('0.4', '2025-01-06T00:05:00.111001Z');
  const b = row('0.5', '2025-01-06T00:05:00.111999Z');
  assert.throws(() => prepareBatch(csv(a, b)), /duplicate host/);
});

test('blank and out-of-range CPU readings fail together with complete audit counts', () => {
  const data = csv(row(''), row('0.2'), row('1.1'), row('-0.01'), row('Infinity'));
  assert.throws(
    () => prepareBatch(data),
    (error) => {
      assert.ok(error instanceof BatchError);
      assert.equal(error.rowsRead, 5);
      assert.equal(error.rowsRejected, 4);
      assert.match(error.message, /record 1: invalid CPU fraction/);
      return true;
    }
  );
});

test('line endings change the file digest even when observations match', () => {
  const lf = csv(row('0.1'));
  const crlf = Buffer.from(lf.toString().replaceAll('\n', '\r\n'));
  assert.deepEqual(prepareBatch(lf).observations, prepareBatch(crlf).observations);
  assert.notEqual(prepareBatch(lf).summary.sha256, prepareBatch(crlf).summary.sha256);
});

for (const [label, input, message] of [
  ['missing column', Buffer.from('host,_time'), /exactly one/],
  ['duplicate header name', Buffer.from(header + ',host'), /exactly one/],
  ['empty export', csv(), /No observations/],
  ['invalid quoting', csv('"bad'), /Malformed CSV/],
  ['load average', csv(row('0.1').replace(',cpu,', ',avg1,')), /unexpected series/],
  ['invalid host', csv(row('0.1').replace('node-a', 'bad host')), /invalid host/],
  ['calendar rollover', csv(row('0.1', '2025-02-30T12:00:00Z')), /UTC timestamp/],
  ['missing UTC suffix', csv(row('0.1', '2025-02-01T12:00:00')), /UTC timestamp/]
]) {
  test('rejects ' + label, () => assert.throws(() => prepareBatch(input), message));
}
