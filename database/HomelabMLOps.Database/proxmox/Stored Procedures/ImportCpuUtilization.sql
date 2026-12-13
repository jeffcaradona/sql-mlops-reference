-- Finish a Running import using its source file digest and validated rows.
-- A new file creates one version. A retry returns the existing version as Skipped.
-- The audit update commits together with the rows so counts describe durable data.
-- Call in autocommit mode. The error path records failure after rollback.
CREATE PROCEDURE [proxmox].[ImportCpuUtilization]
    @ImportRunId bigint,
    @ContentHash varbinary(max),
    @Rows [proxmox].[CpuUtilizationInput] READONLY
AS
BEGIN
    SET NOCOUNT ON;

    IF @@TRANCOUNT <> 0
        THROW 51004, 'Use autocommit mode.', 1;
    SET XACT_ABORT ON;
    DECLARE @DatasetId int, @VersionId int, @VersionNumber int,
            @SourceType varchar(32),
            @SourceReference nvarchar(2048),
            @Status varchar(20), @ReadCount bigint = 0,
            @Rejected bigint = 0, @Imported bigint = 0;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Lock the attempt first. A concurrent call for the same run must wait
        -- for the first call to close it before rechecking the Running predicate.
        SELECT @DatasetId = DatasetId, @SourceType = SourceType,
               @SourceReference = SourceReference
        FROM [ops].[ImportRun] WITH (UPDLOCK, HOLDLOCK)
        WHERE ImportRunId = @ImportRunId AND [Status] = 'Running';
        IF @DatasetId IS NULL
            THROW 51005, 'Run missing or already closed.', 1;

        SELECT @ReadCount = COUNT_BIG(*) FROM @Rows;
        IF @ReadCount = 0
            THROW 51006, 'Empty CPU dataset.', 1;

        -- Validate the 32-byte SHA-256 length before a fixed-width conversion
        -- can pad or truncate an invalid digest. The source bytes stay in Node.
        IF @ContentHash IS NULL OR DATALENGTH(@ContentHash) <> 32
            THROW 51007, 'Expected 32 raw SHA-256 bytes.', 1;

        SELECT @Rejected = COUNT_BIG(*) FROM @Rows
        WHERE TRIM(Host) = '' OR CpuUtilization NOT BETWEEN 0 AND 1;
        IF @Rejected > 0
            THROW 51008, 'Invalid host or CPU fraction.', 1;

        -- All writers using this procedure lock the same dataset before checking
        -- its hash. Otherwise two runs could both decide a file is new and
        -- both allocate the same next number. Keep this lock through commit.
        IF NOT EXISTS (
            SELECT 1 FROM [data].[Dataset] WITH (UPDLOCK, HOLDLOCK)
            WHERE DatasetId = @DatasetId AND [Name] = N'proxmox-cpu-utilization'
        ) THROW 51009, 'Expected dataset proxmox-cpu-utilization.', 1;

        SELECT @VersionId = DatasetVersionId, @VersionNumber = VersionNumber
        FROM [data].[DatasetVersion]
        WHERE DatasetId = @DatasetId AND ContentHash = CONVERT(binary(32), @ContentHash);

        IF @VersionId IS NULL
        BEGIN
            SELECT @VersionNumber = ISNULL(MAX(VersionNumber), 0) + 1
            FROM [data].[DatasetVersion] WITH (UPDLOCK, HOLDLOCK)
            WHERE DatasetId = @DatasetId;

            INSERT [data].[DatasetVersion]
                (DatasetId, VersionNumber, SourceType, SourceReference, ContentHash, [RowCount])
            VALUES (@DatasetId, @VersionNumber, @SourceType, @SourceReference,
                    CONVERT(binary(32), @ContentHash), @ReadCount);
            SET @VersionId = CONVERT(int, SCOPE_IDENTITY());

            INSERT [proxmox].[CpuUtilization]
                (DatasetVersionId, Host, ObservedAtUtc, CpuUtilization)
            SELECT @VersionId, Host, ObservedAtUtc, CpuUtilization FROM @Rows;

            -- Read the insert count immediately. Another statement can reset it.
            SET @Imported = ROWCOUNT_BIG();
            SET @Status = 'Completed';
        END
        ELSE
            SET @Status = 'Skipped';

        UPDATE [ops].[ImportRun]
        SET DatasetVersionId = @VersionId, [Status] = @Status,
            RowsRead = @ReadCount, RowsImported = @Imported,
            CompletedAtUtc = SYSUTCDATETIME()
        WHERE ImportRunId = @ImportRunId;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        -- The failure update needs a writable transaction after a SQL error.
        -- Roll back first so partial rows disappear and the original run survives.
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        DECLARE @Message nvarchar(4000) = ERROR_MESSAGE();
        EXEC [ops].[FailImportRun] @ImportRunId, @Message, @ReadCount, @Rejected;
        THROW;
    END CATCH;

    SELECT @ImportRunId AS ImportRunId, @Status AS [Status],
           @VersionId AS DatasetVersionId, @VersionNumber AS VersionNumber,
           @ReadCount AS RowsRead, @Imported AS RowsImported;
END;
