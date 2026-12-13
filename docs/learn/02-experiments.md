[Learning path](README.md) / Lesson 2 of 5

# What changes when you edit the input?

A file can change while its measurements stay the same. A measurement can also be missing while its row is present. This lesson separates file identity, observation identity and data quality.

After [installing dependencies](README.md), enter `node` at the repository root. You should see a `>` prompt. Paste the following JavaScript into that prompt. Keep the same session open for all three experiments. Nothing here writes a file or contacts SQL Server.

```js
const { prepareBatch } = await import('./src/core/proxmox-cpu.js')
const header = 'host,_time,_value,_measurement,_field,object'
const point = (value, at = '00:05:00') =>
  ['node-a', '2025-01-06T' + at + 'Z', value, 'cpustat', 'cpu', 'nodes'].join(',')
const batch = (...rows) => Buffer.from([header, ...rows].join('\n'))
const inspect = bytes => {
  try {
    return prepareBatch(bytes)
  } catch (error) {
    return { message: error.message, read: error.rowsRead, rejected: error.rowsRejected }
  }
}
```

This is the **functional core** in isolation. We supply the bytes ourselves. The function returns data or reports a validation error. The **imperative shell** usually reads those bytes from disk and sends valid observations to SQL Server. Here we can vary one input at a time.

## 1. Does blank mean idle?

```js
inspect(batch(point('0')))
inspect(batch(point('')))
inspect(batch(point('0.5'), point('1.2', '00:10:00')))
```

<details>
<summary>Predict the three outcomes, then compare</summary>

1. Zero means a measured idle CPU. One observation survives.
2. The empty value is rejected. JavaScript evaluates `Number('')` as zero, so the core also checks the original text.
3. The second reading claims 120% of the node's capacity in a series bounded by 0 and 1. The error reports two rows read, one rejected. The entire batch is withheld.

The all-or-nothing policy keeps the registered snapshot consistent with the file. An alternative importer might quarantine bad rows. It would need to retain enough information to reconstruct which subset was accepted.

</details>

## 2. Do two different timestamps always make two keys?

```js
inspect(batch(point('0.1', '00:05:00.111001'), point('0.2', '00:05:00.111999')))
inspect(batch(point('0.1', '00:05:00.111001'), point('0.2', '00:05:00.112000')))
```

<details>
<summary>Which pair can SQL represent?</summary>

The first pair collapses into the same millisecond in JavaScript. Both would reach SQL as `00:05:00.111` for the same host and version. The core rejects the duplicate.

The second pair occupies two distinct milliseconds. Both observations are retained, with `offGrid` equal to 2. A time can be representable and still fall outside the expected five-minute boundaries.

</details>

## 3. Same observations, same version?

```js
const lf = batch(point('0.5'))
const crlf = Buffer.from(lf.toString().replaceAll('\n', '\r\n'))
const first = prepareBatch(lf)
const second = prepareBatch(crlf)
JSON.stringify(first.observations) === JSON.stringify(second.observations)
first.summary.sha256 === second.summary.sha256
```

<details>
<summary>Why do these comparisons disagree?</summary>

They return `true` and `false`. The CSV parser understands both line endings, but SHA-256 sees different bytes. The current version policy would accept the two files as distinct snapshots of the same logical dataset. Renaming the file without changing its bytes would reuse the version.

A different policy could hash normalized observations. You would first need to define a stable row order, timestamp precision, number format and treatment of metadata.

</details>

Enter `.exit` to leave Node. Open the [unit tests](../../test/proxmox-cpu.test.js) and find the test that protects each behavior. A test turns a prediction into a rule the next developer can run.

**What have we established?** We know how the core interprets the bytes. Only a live database can demonstrate whether the transaction actually commits and whether a retry reuses the version.

[Next / Reconstruct a retry](03-retries.md)
