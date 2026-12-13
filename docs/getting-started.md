# Import the same file twice

The goal is to see two audit rows, one dataset version and 48 stored observations. Start with a checkout that includes the importer, SQL project and example. Run shell commands from the repository root.

For the reasoning behind each step, follow [one observation](learn/01-observation.md) and [investigate a retry](learn/03-retries.md). The [gap exercise](learn/05-extension.md) can be done entirely offline after installing dependencies.

## 1. Inspect the sample offline

Use Node.js 24 with npm. Installation needs access to the dependency registry. The dry run itself works offline.

```sh
npm ci
npm test
npm run import:proxmox -- --dry-run examples/proxmox-cpu/synthetic.csv
```

The [sample](../examples/proxmox-cpu/synthetic.csv) contains synthetic five-minute means for two nodes from 00:05 to 02:00 UTC on 6 January 2025. A value of 0.05 means 5% CPU usage. The spike on node-a is intentional. Each pair of host and UTC timestamp must be unique at millisecond precision.

Expect 48 rows and zero off-grid timestamps. The supplied LF file has SHA-256 `e97e05e48be4d9a2707105dfd5bff2580e07697b78a08815c0322981a9f55372`. Changing line endings changes the hash. Keep the same file for both attempts.

## 2. Publish to an isolated database

Use SQL Server 2022 with SQL authentication, a reachable TCP endpoint and a certificate your client trusts. In VS Code with SQL database project support and the .NET SDK installed, open [the project](../database/HomelabMLOps.Database/HomelabMLOps.Database.sqlproj). Build it, choose Publish and target a fresh database named **SqlMlopsDemo**. Review the generated script and publish with a deployment account.

Use a separate database for this exercise. The importer assigns every export to the logical dataset `proxmox-cpu-utilization`, including synthetic exports.

Ask the SQL administrator to provision a dedicated SQL login for this demo. For an existing login named `svc_sql_mlops_demo`, run the following once as an administrator after publishing.

```sql
USE [SqlMlopsDemo];
GO
CREATE USER [svc_sql_mlops_demo] FOR LOGIN [svc_sql_mlops_demo];
ALTER ROLE [mlops_ingestion] ADD MEMBER [svc_sql_mlops_demo];
GO
```

The role can execute the ingestion procedures and use the table type. Use a separate reader or administrator to inspect the tables.

## 3. Configure the CLI

In a fresh checkout, create a local, Git-ignored `.env` with the settings below. Substitute your actual endpoint, port and credentials. Keep any existing project credentials separate. Environment variables already set in your shell take precedence. Confirm the database is SqlMlopsDemo before importing. If omitted, SQL_DATABASE defaults to HomeLabMLOps.

```dotenv
SQL_SERVER=your-sql-host
SQL_PORT=1433
SQL_DATABASE=SqlMlopsDemo
SQL_USER=svc_sql_mlops_demo
SQL_PASSWORD="replace-locally"
SQL_TRUST_CERT=false
```

## 4. Run the same command twice

```sh
npm run import:proxmox -- examples/proxmox-cpu/synthetic.csv
npm run import:proxmox -- examples/proxmox-cpu/synthetic.csv
```

Look for Completed then Skipped. ImportRunId should change. DatasetVersionId should stay the same. The second attempt should report zero rows imported. If an earlier demo already loaded the file, both attempts can be skipped.

## 5. Inspect the database

Open [inspect.sql](../examples/proxmox-cpu/inspect.sql) in a query window connected to SqlMlopsDemo using the reader or administrator. The first result lists attempts. The second groups stored rows by version and host. Expect two rows of 24 observations each for the new version.

If the CLI reports a connection error before an import ID appears, check server, port, certificate and credentials. If an ID appears, inspect the corresponding audit row before retrying. A disconnected client can leave a run marked Running.
