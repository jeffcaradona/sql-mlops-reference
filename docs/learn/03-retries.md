[Learning path](README.md) / Lesson 3 of 5

# Did the second import duplicate the data?

A client sends 48 rows. The server commits. The client loses the reply and starts another attempt. The second run says `Skipped`. Was anything lost?

## Separate four questions

| Question | SQL table | What one row means |
|---|---|---|
| What are we collecting? | [data.Dataset](../../database/HomelabMLOps.Database/data/Tables/Dataset.sql) | A named series, such as node CPU utilization |
| Which snapshot? | [data.DatasetVersion](../../database/HomelabMLOps.Database/data/Tables/DatasetVersion.sql) | A file digest within one dataset, with its own version ID |
| What did the importer try? | [ops.ImportRun](../../database/HomelabMLOps.Database/ops/Tables/ImportRun.sql) | An attempt that reached the audit log |
| What did we store? | [proxmox.CpuUtilization](../../database/HomelabMLOps.Database/proxmox/Tables/CpuUtilization.sql) | One measurement for a host and time within a version |

A version number counts snapshots within a dataset. A version ID identifies one specific snapshot in this database. An import run ID identifies an attempt. The numbers can happen to match on a fresh database. They serve different purposes.

## Find the point where a retry becomes safe

```mermaid
flowchart TD
    A["Start an audit row"] --> B{"File valid?"}
    B -->|No| C["Record failure"]
    B -->|Yes| D["Begin transaction and lock the run and dataset"]
    D --> E{"Digest already registered?"}
    E -->|Yes| F["Link existing version and mark Skipped"]
    E -->|No| G["Insert version and observations"]
    G --> H["Mark Completed"]
    F --> I["Commit"]
    H --> I
    G -->|SQL error| J["Roll back the transaction"]
    J --> C
```

Read [StartImportRun](../../database/HomelabMLOps.Database/ops/Stored%20Procedures/StartImportRun.sql), then follow `BEGIN TRANSACTION` through [ImportCpuUtilization](../../database/HomelabMLOps.Database/proxmox/Stored%20Procedures/ImportCpuUtilization.sql).

- **Before the transaction**, the attempt already exists. This is why a failed import can leave an explanation behind.
- **Inside the transaction**, two workers importing the same dataset must take turns at the digest check. Without coordination, both could see an absent hash and choose the same next version number. Unique constraints provide a second line of defense.
- **On commit**, the new version, its rows and the final audit update become visible together. If the digest exists, only the audit row needs updating.
- **After a lost reply**, the client may try to mark the run failed. [FailImportRun](../../database/HomelabMLOps.Database/ops/Stored%20Procedures/FailImportRun.sql) updates only rows still marked `Running`. A committed result survives that late message.

The stored observations are **idempotent** for identical bytes within a dataset. Repeating the import leaves the same observations. The audit log deliberately grows with each attempt.

## Work the incident

Assume a fresh demo database. Here are two illustrative rows from the audit log. The numbers are chosen to keep the identifiers distinct.

| Run ID | Version ID | Status | Read | Imported | Rejected |
|---:|---:|---|---:|---:|---:|
| 41 | 7 | Completed | 48 | 48 | 0 |
| 42 | 7 | Skipped | 48 | 0 | 0 |

**Predict** how many rows the following query returns in its count. Both attempts refer to version 7, which holds 48 observations.

```sql
SELECT COUNT_BIG(*) AS JoinedRows
FROM ops.ImportRun AS r
JOIN proxmox.CpuUtilization AS c
  ON c.DatasetVersionId = r.DatasetVersionId
WHERE r.DatasetVersionId = 7;
```

<details>
<summary>Why can a correct import produce a count of 96?</summary>

The join pairs each measurement with both attempts. That produces 2 times 48 rows. SQL has stored only 48 measurements. Training on this join would give more weight to snapshots with more retries.

To count measurements, start from the table whose rows represent measurements. Use the actual version ID from your database.

```sql
SELECT DatasetVersionId, Host, COUNT_BIG(*) AS Measurements
FROM proxmox.CpuUtilization
GROUP BY DatasetVersionId, Host
ORDER BY DatasetVersionId, Host;
```

For version 7, expect 24 per host. The [inspection script](../../examples/proxmox-cpu/inspect.sql) applies this same principle.

</details>

## Optional live lab

Follow [the isolated SQL Server setup](../getting-started.md) in `SqlMlopsDemo`. Run the same sample twice and inspect both result sets. Record which IDs stayed the same. If both attempts say `Skipped`, look for an earlier successful import.

**What if the status stays Running?** A process can stop before it sends a final status. Look up the run and the dataset digest before deciding what to retry. A stale status alone cannot tell you why the process stopped.

**What if a colleague gets a different version ID?** Two databases can allocate different IDs for identical bytes. Compare the dataset name and SHA-256 across databases. Record the code revision as well, since a different importer can interpret the same bytes differently.

[Next / Challenge a forecast](04-forecast.md)
