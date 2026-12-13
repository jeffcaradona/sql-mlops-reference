# SQL MLOps Reference

What happens if a scheduled import runs twice? This project shows how to keep a single dataset version and an audit record for each attempt using Node.js and SQL Server 2022.

The working example imports five-minute CPU measurements. The included CSV is entirely synthetic. You can run the offline demo without a hypervisor, a telemetry server or database credentials.

## Learn how the pipeline works

[Start the five short lessons](docs/learn/README.md). Follow one measurement into SQL Server, change the input, investigate a retry, score a prediction by hand and write a gap detector. You can read the worked examples without installing anything.

If the same file is imported twice, a query can count 96 rows even when only 48 measurements exist. [Work through the retry investigation](docs/learn/03-retries.md) to see why.

## Try the importer

From the repository root, use Node.js 24 and npm.

```sh
npm ci
npm test
npm run import:proxmox -- --dry-run examples/proxmox-cpu/synthetic.csv
```

Expect 48 observations, 24 each for `node-a` and `node-b`, and `offGrid: 0`. The dry run hashes the file and validates the observations in memory. It skips SQL binding and opens no database connection.

[Run the SQL Server demo](docs/getting-started.md) to see how duplicate detection works. With a fresh demo database, the two commands produce these outcomes.

| Attempt | Status | Rows read | Rows inserted | Dataset version |
|---|---|---:|---:|---:|
| First | Completed | 48 | 48 | 1 |
| Second, same bytes | Skipped | 48 | 0 | 1 |

## How the pieces fit

- The [CLI](src/cli/import-proxmox.js) reads connection settings and prints a summary.
- The [pipeline](src/pipelines/proxmox-cpu.js) coordinates file access, audit records and failure handling.
- The [core](src/core/proxmox-cpu.js) validates the observations and computes the source hash. The [SQL adapter](src/database/ingestion.js) binds a complete batch to the import procedure.
- The [database project](database/HomelabMLOps.Database/) defines the tables, procedures and ingestion role. SQL Server records the attempt, checks the hash and commits a new version together with its observations.

See [Contributing](CONTRIBUTING.md) for the decisions behind the code, how to run the tests and which changes require a live database.

## Scope

This release covers dataset ingestion, version history and import auditing. The next experiment will compare a five-minute CPU forecast against carrying forward the last observation. Profiling, training and scoring are planned. The two-hour fixture is sized for demonstrating ingestion.

[Why SQL Server and Node.js?](docs/decisions/0001-ingestion.md)
