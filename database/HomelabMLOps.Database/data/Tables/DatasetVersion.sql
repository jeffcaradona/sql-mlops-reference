-- A version identifies a file within a dataset. VersionNumber orders imports
-- within that dataset. Experiments can reference DatasetVersionId directly.
-- The importer hashes the original bytes, so even line endings can change identity.
CREATE TABLE [data].[DatasetVersion]
(
    [DatasetVersionId] INT IDENTITY(1,1) NOT NULL,
    [DatasetId] INT NOT NULL,
    [VersionNumber] INT NOT NULL,
    [SourceType] VARCHAR(32) NOT NULL,
    [SourceReference] NVARCHAR(2048) NULL,
    [ContentHash] BINARY(32) NOT NULL,
    [RowCount] BIGINT NOT NULL,
    [Description] NVARCHAR(1000) NULL,
    [CreatedAtUtc] DATETIME2(3) NOT NULL
        CONSTRAINT [DF_DatasetVersion_CreatedAtUtc]
        DEFAULT SYSUTCDATETIME(),

    CONSTRAINT [PK_DatasetVersion]
        PRIMARY KEY CLUSTERED ([DatasetVersionId]),

    CONSTRAINT [FK_DatasetVersion_Dataset]
        FOREIGN KEY ([DatasetId])
        REFERENCES [data].[Dataset] ([DatasetId]),

    CONSTRAINT [UQ_DatasetVersion_Version]
        UNIQUE ([DatasetId], [VersionNumber]),

    -- Separate datasets may share a file. Replays within one dataset share a version.
    CONSTRAINT [UQ_DatasetVersion_ContentHash]
        UNIQUE ([DatasetId], [ContentHash]),

    CONSTRAINT [CK_DatasetVersion_VersionNumber]
        CHECK ([VersionNumber] > 0),

    CONSTRAINT [CK_DatasetVersion_RowCount]
        CHECK ([RowCount] >= 0)
);
