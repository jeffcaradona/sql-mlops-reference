-- Each invocation that reaches StartImportRun gets an audit row.
-- A failed read can leave DatasetVersionId empty. A skipped retry refers to
-- the version already on file and records zero newly inserted observations.
CREATE TABLE [ops].[ImportRun]
(
    [ImportRunId] BIGINT IDENTITY(1,1) NOT NULL,
    [DatasetId] INT NOT NULL,
    [DatasetVersionId] INT NULL,
    [SourceType] VARCHAR(32) NOT NULL,
    [SourceReference] NVARCHAR(2048) NULL,
    [Status] VARCHAR(20) NOT NULL
        CONSTRAINT [DF_ImportRun_Status]
        DEFAULT 'Running',
    [RowsRead] BIGINT NOT NULL
        CONSTRAINT [DF_ImportRun_RowsRead]
        DEFAULT 0,
    [RowsImported] BIGINT NOT NULL
        CONSTRAINT [DF_ImportRun_RowsImported]
        DEFAULT 0,
    [RowsRejected] BIGINT NOT NULL
        CONSTRAINT [DF_ImportRun_RowsRejected]
        DEFAULT 0,
    [ErrorMessage] NVARCHAR(MAX) NULL,
    [StartedAtUtc] DATETIME2(3) NOT NULL
        CONSTRAINT [DF_ImportRun_StartedAtUtc]
        DEFAULT SYSUTCDATETIME(),
    [CompletedAtUtc] DATETIME2(3) NULL,

    CONSTRAINT [PK_ImportRun]
        PRIMARY KEY CLUSTERED ([ImportRunId]),

    CONSTRAINT [FK_ImportRun_Dataset]
        FOREIGN KEY ([DatasetId])
        REFERENCES [data].[Dataset] ([DatasetId]),

    CONSTRAINT [FK_ImportRun_DatasetVersion]
        FOREIGN KEY ([DatasetVersionId])
        REFERENCES [data].[DatasetVersion] ([DatasetVersionId]),

    CONSTRAINT [CK_ImportRun_Status]
        CHECK ([Status] IN
            ('Running', 'Completed', 'Failed', 'Skipped')),

    -- Skipped batches still read the file. A rejected batch can also contain
    -- valid rows that were never inserted. Both cases explain the inequality.
    CONSTRAINT [CK_ImportRun_RowCounts]
        CHECK (
            [RowsRead] >= 0
            AND [RowsImported] >= 0
            AND [RowsRejected] >= 0
            AND [RowsImported] + [RowsRejected] <= [RowsRead]
        ),

    CONSTRAINT [CK_ImportRun_Completion]
        CHECK (
            ([Status] = 'Running' AND [CompletedAtUtc] IS NULL)
            OR
            ([Status] <> 'Running'
             AND [CompletedAtUtc] IS NOT NULL
             AND [CompletedAtUtc] >= [StartedAtUtc])
        ),

    CONSTRAINT [CK_ImportRun_CompletedVersion]
        CHECK (
            [Status] <> 'Completed'
            OR [DatasetVersionId] IS NOT NULL
        )
);
