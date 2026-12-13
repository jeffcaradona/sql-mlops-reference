-- Pass a complete batch in one call. The Node adapter binds by position.
-- Keep this order aligned with cpuTable() in src/database/ingestion.js.
-- Two timestamps within the same millisecond share one key for a given host.
CREATE TYPE [proxmox].[CpuUtilizationInput] AS TABLE
(
    [Host] varchar(64) NOT NULL,
    [ObservedAtUtc] datetime2(3) NOT NULL,
    [CpuUtilization] float(53) NOT NULL,
    PRIMARY KEY ([Host], [ObservedAtUtc])
);
