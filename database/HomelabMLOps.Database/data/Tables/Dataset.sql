-- One name identifies a logical series across repeated imports.
-- Keep the name stable when the file path or collection date changes.
CREATE TABLE [data].[Dataset]
(
    [DatasetId] INT IDENTITY(1,1) NOT NULL,
    [Name] NVARCHAR(128) NOT NULL,
    [Description] NVARCHAR(1000) NULL,
    [CreatedAtUtc] DATETIME2(3) NOT NULL
        CONSTRAINT [DF_Dataset_CreatedAtUtc]
        DEFAULT SYSUTCDATETIME(),

    CONSTRAINT [PK_Dataset]
        PRIMARY KEY CLUSTERED ([DatasetId]),

    CONSTRAINT [UQ_Dataset_Name]
        UNIQUE ([Name])
);
