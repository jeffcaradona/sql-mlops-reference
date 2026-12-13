-- Record the failure after rollback. RowsRejected counts known invalid rows.
-- A file read or transport failure can have zero rejected rows and still fail.
CREATE PROCEDURE [ops].[FailImportRun]
    @ImportRunId bigint,
    @ErrorMessage nvarchar(max),
    @RowsRead bigint = 0,
    @RowsRejected bigint = 0
AS
BEGIN
    SET NOCOUNT ON;

    -- A late client error must never overwrite a terminal state.
    UPDATE [ops].[ImportRun]
    SET [Status] = 'Failed', CompletedAtUtc = SYSUTCDATETIME(),
        ErrorMessage = @ErrorMessage, RowsRead = @RowsRead,
        RowsRejected = @RowsRejected, RowsImported = 0
    WHERE ImportRunId = @ImportRunId AND [Status] = 'Running';
END;
