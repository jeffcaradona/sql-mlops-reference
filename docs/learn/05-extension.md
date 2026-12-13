[Learning path](README.md) / Lesson 5 of 5

# Add a rule without changing the importer

A colleague asks whether the readings are evenly spaced. You have already seen that `offGrid: 0` cannot answer that question. Build a small gap detector in a local scratch folder or a learning branch. This exercise leaves ingestion and the stored observations alone.

## Define the rule before coding

Given observations from **one dataset version**, report missing five-minute readings **between** observed times for each host. Use only readings on the expected grid. Return the host, the times immediately before and after each gap, and the count of missing readings.

| Host | Received window ends | Expected result |
|---|---|---|
| a | 00:05, 00:15 | One missing reading at 00:10 |
| b | 00:10, 00:15 | No internal gap |

Pooling these readings would hide a's gap. Also, we cannot infer whether b should have reported at 00:05 without a declared monitoring start time.

## Write the example as a test

Create a folder named `practice` in your local checkout. Save the following as `practice/gaps.test.mjs`.

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findGaps } from './gaps.mjs';

const minute = 60_000;
const point = (host, minutes) => ({ host, observedAtMs: minutes * minute });

test('another host and a partial window cannot fill a missing reading', () => {
  const input = [point('a', 15), point('b', 10), point('a', 5), point('a', 9), point('b', 15)];
  const original = structuredClone(input);
  assert.deepEqual(findGaps(input), [
    { host: 'a', beforeMs: 5 * minute, afterMs: 15 * minute, missing: 1 }
  ]);
  assert.deepEqual(input, original);
});
```

The test uses minutes after the Unix epoch so you can see the intervals without doing calendar arithmetic. It deliberately supplies rows out of order.

Create `practice/gaps.mjs` with a first attempt.

```js
export function findGaps(observations) {
  return [];
}
```

Run this from the repository root.

```sh
node --test practice/gaps.test.mjs
```

Expect a failing assertion showing the missing result. That confirms your example can distinguish an implementation that simply reports no problems.

## Work out the algorithm

Start with one host and the times 5 and 15. Ten minutes elapsed. Divide by five to get two expected steps. The reading at 15 accounts for one of them, so one is missing.

Try implementing the rule now. Which values must you keep between iterations? How will you avoid sorting the caller's original array in place?

<details>
<summary>One possible implementation for practice/gaps.mjs</summary>

```js
const WINDOW_MS = 5 * 60 * 1_000;

export function findGaps(observations) {
  const lastTime = new Map();
  const gaps = [];
  const ordered = observations
    .filter(row => row.observedAtMs % WINDOW_MS === 0)
    .sort((a, b) => a.observedAtMs - b.observedAtMs);

  for (const { host, observedAtMs: afterMs } of ordered) {
    const beforeMs = lastTime.get(host);
    if (beforeMs !== undefined) {
      const missing = (afterMs - beforeMs) / WINDOW_MS - 1;
      if (missing > 0) gaps.push({ host, beforeMs, afterMs, missing });
    }
    lastTime.set(host, afterMs);
  }
  return gaps;
}
```

`filter` produces a new array, so sorting leaves the input order intact. The map tracks one previous time per host. A timestamp of zero is valid, which is why the code checks for `undefined`. The function assumes validated observations from one snapshot. It cannot tell you why the collector missed a window.

Run the command again. The supplied case should pass.

</details>

## Connect the new rule to real input

Save this as `practice/try-gaps.mjs`. Use `node practice/try-gaps.mjs` from the root.

```js
import { readFile } from 'node:fs/promises';
import { prepareBatch } from '../src/core/proxmox-cpu.js';
import { findGaps } from './gaps.mjs';

const bytes = await readFile('examples/proxmox-cpu/synthetic.csv');
const { observations } = prepareBatch(bytes);
console.log(findGaps(observations));

const withoutOne = observations.filter(row =>
  !(row.host === 'node-a' && row.observedAtMs === Date.parse('2025-01-06T00:10:00Z'))
);
console.log(findGaps(withoutOne));
```

Expect an empty list first and one missing reading for node-a second. The CSV stays untouched. File access belongs in this small script, while the rule can be exercised entirely from memory.

## Transfer the idea

- **Extend the test.** Use 00:05 and 00:25. You should find three missing readings. Add a case with only one reading and explain why an empty result is inconclusive.
- **Think in SQL.** Which columns would you partition by for `LAG(ObservedAtUtc)`? Use both version and host, order by time, and apply the same grid policy before calculating the previous time.
- **Make a modeling decision.** Should a forecast immediately after an outage use older history? State the prediction horizon and the minimum consecutive history first. Then decide whether the prediction is eligible.

When you can explain why a successful import can still contain a time gap, you are ready to design a profiling step. [Return to the learning path](README.md).
