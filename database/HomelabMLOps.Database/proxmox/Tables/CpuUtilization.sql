-- One row represents a host's mean CPU fraction over a source window.
-- Keep the UTC window end from the export, including any partial last window.
-- The key supports reading one host in time order within a specific version.
CREATE TABLE [proxmox].[CpuUtilization]
(
    [DatasetVersionId] INT NOT NULL,
    [Host] VARCHAR(64) NOT NULL,
    [ObservedAtUtc] DATETIME2(3) NOT NULL,
    [CpuUtilization] FLOAT(53) NOT NULL,

    CONSTRAINT [PK_CpuUtilization]
        PRIMARY KEY CLUSTERED
        (
            [DatasetVersionId],
            [Host],
            [ObservedAtUtc]
        ),

    CONSTRAINT [FK_CpuUtilization_DatasetVersion]
        FOREIGN KEY ([DatasetVersionId])
        REFERENCES [data].[DatasetVersion] ([DatasetVersionId]),

    -- Store 0.25 for 25 percent. Convert only when presenting results.
    CONSTRAINT [CK_CpuUtilization_Range]
        CHECK ([CpuUtilization] BETWEEN 0 AND 1)
);
