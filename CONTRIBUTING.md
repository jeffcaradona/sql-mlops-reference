# Working on the importer

Use Node.js 24. Run `npm ci` once, then `npm test` for the offline suite. Run the [database demo](docs/getting-started.md) when changing the SQL boundary. A successful dry run tells us the file can be decoded. Only a real database can establish that permissions, locks and rollback behave as expected.

## Follow one observation

1. The [CLI](src/cli/import-proxmox.js) owns credentials, the connection lifetime and terminal output.
2. The [pipeline](src/pipelines/proxmox-cpu.js) starts the audit record before file access. Its optional store lets the same code run offline.
3. The [functional core](src/core/proxmox-cpu.js) receives bytes. It returns observations and a summary, or throws a validation error with the counts we know. Its temporary maps and counters belong to that call. It cannot read a file, open a connection or change caller-owned state.
4. The [SQL adapter](src/database/ingestion.js) turns observations into a table-valued parameter, a set of rows passed to one procedure call. SQL Server decides whether to create a version or reuse one.

## Decisions that affect correctness

| When changing | Preserve this behavior | Where to look |
|---|---|---|
| CSV handling | SHA-256 covers the original bytes. Changing whitespace can create a new version. | [Core tests](test/proxmox-cpu.test.js) |
| Time precision | Two times can collapse to one SQL millisecond. Validate the key SQL will store. | Core tests and the observation primary key |
| Missing data | An empty CPU field fails validation. A measured zero is valid. A partial window stays visible. | Core tests |
| Retry and failure handling | A late client failure must leave a completed or skipped run intact. A second attempt gets its own audit row. | [Pipeline tests](test/import-run.test.js) and the Running predicate in FailImportRun |
| SQL input shape | The driver sends values in column order. Coordinate changes to the type and the adapter. | [Adapter test](test/ingestion.test.js) and CpuUtilizationInput.sql |
| Concurrent imports | Acquire the dataset lock before deciding whether to allocate a version. Keep that lock through commit. | ImportCpuUtilization.sql and the two unique keys in DatasetVersion.sql |

## Teach the next change

When changing a rule that affects a reader's conclusions, update the corresponding [lesson](docs/learn/README.md) alongside the code. If the rule is new, use this structure.

1. Ask a question someone might actually encounter. Give them a small input with units.
2. Ask for a prediction before showing the command or calculation.
3. Work one example by hand and trace it to a function, table or test.
4. Change one assumption. Explain why the result changes and what the example cannot establish.
5. Give readers a related problem to solve independently and a way to check their answer.

For a model, also specify when the prediction is made, what information is available then, the comparison rule and how to interpret the error. Label illustrative work separately from supported features.

Keep setup steps in the setup guide, trade-offs in decision records and local implementation constraints next to the code. Link to them from the lesson.

## Writing and reviewing changes

- Start with a small example that would fail if the rule changed. For a bug, include the input that exposed it. Keep real exports out of committed fixtures.
- Put calculations and validation in functions with explicit inputs. Keep decisions that require a consistent view of concurrent writes inside the SQL transaction.
- Name units and domain limits where they enter the code. A name like `WINDOW_MS` tells a reviewer why the divisor matters. A direct comparison with zero is fine when its meaning is clear.
- Explain the constraint and the consequence of violating it near the relevant line. For example, "Read the insert count immediately. Another statement can reset it." Use a decision record for trade-offs that span files.
- Use two spaces in JavaScript and four in SQL. Keep SQL project grants in separate batches. Run `git diff --cached --check` after staging.

For a new data source, start with its own small fixture and validation rules. The existing SQL procedure checks the dataset name and expects node CPU fractions. Reusing it for another measurement would give that data the wrong identity.
