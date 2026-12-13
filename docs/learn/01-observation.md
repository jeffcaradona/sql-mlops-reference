[Learning path](README.md) / Lesson 1 of 5

# What did the first row measure?

Suppose a colleague says "the server was at 0.05646." Before using the number, you need a unit, a time interval and a machine. Start at the [sample CSV](../../examples/proxmox-cpu/synthetic.csv). The lines beginning with `#` describe the export. The next line names the columns.

These six fields come from the first observation.

| CSV field | Value | How to read it |
|---|---|---|
| `host` | `node-a` | The machine being measured |
| `_time` | `2025-01-06T00:05:00Z` | End of the first five-minute window, in UTC |
| `_value` | `0.05646` | Mean CPU use as a fraction of capacity |
| `_measurement` | `cpustat` | Family of measurements |
| `_field` | `cpu` | CPU use. The same family can include other quantities. |
| `object` | `nodes` | Host-level measurement |

The mean during that window was **5.646%**. The export gives us no way to reconstruct the highest one-second reading. Even 0% for half a window and 11.292% for the other half would yield the same mean.

The sample mimics an export that has already been averaged. The importer assumes this meaning. It cannot determine the averaging method from timestamps alone. If the upstream query changes from mean to maximum, the numbers could still pass every range check.

## Trace the observation

Follow the row by opening the links in order. Search for each function name.

1. [`main`](../../src/cli/import-proxmox.js) reads the command. With `--dry-run` it skips opening a SQL connection.
2. [`importCpu`](../../src/pipelines/proxmox-cpu.js) reads the file as bytes. A live import first opens an audit record so a failed read can be recorded.
3. [`prepareBatch`](../../src/core/proxmox-cpu.js) finds each column by name. `decodeRow` checks the series, host, UTC timestamp and CPU fraction. The output has three fields.

```js
{
  host: 'node-a',
  observedAtMs: 1736121900000,
  cpu: 0.05646
}
```

`observedAtMs` counts milliseconds since 1970-01-01 UTC. You can recover the human-readable time with `new Date(1736121900000).toISOString()`. During a dry run, the CLI prints the summary and stops.

**4.** In a live run, [`cpuTable`](../../src/database/ingestion.js) converts the time to a JavaScript Date and adds three values to a **table-valued parameter**. Think of it as a table passed into a stored procedure in one call. See the matching [SQL type](../../database/HomelabMLOps.Database/proxmox/Types/CpuUtilizationInput.sql).

**5.** [`ImportCpuUtilization`](../../database/HomelabMLOps.Database/proxmox/Stored%20Procedures/ImportCpuUtilization.sql) decides whether this file needs a new version. When it does, SQL adds that version's ID to each [stored observation](../../database/HomelabMLOps.Database/proxmox/Tables/CpuUtilization.sql).

## Why three fields become four

The database key combines `DatasetVersionId`, `Host` and `ObservedAtUtc`. A key answers "which measurements count as the same row?" Imagine a corrected export arrives tomorrow.

| Version | Host | UTC time | CPU fraction | Accept this key? |
|---|---|---|---:|---|
| 1 | node-a | 00:05 | 0.05646 | Yes, first observation |
| 1 | node-b | 00:05 | 0.09100 | Yes, another host |
| 1 | node-a | 00:05 | 0.06000 | No, conflicts with the first row |
| 2 | node-a | 00:05 | 0.06000 | Yes, new snapshot |

The last three rows illustrate possible inputs. Keeping the version in the key lets someone reproduce a calculation using the earlier value.

<details>
<summary>What would break if the key contained only the timestamp?</summary>

Two machines can report at the same instant. The second machine's observation would collide with the first. A corrected snapshot would also collide with its predecessor. A timestamp alone cannot identify the source or the snapshot.

</details>

**Try explaining it aloud.** What information did we keep, and which details disappeared when the source averaged five minutes of activity?

[Next / Change the input](02-experiments.md)
