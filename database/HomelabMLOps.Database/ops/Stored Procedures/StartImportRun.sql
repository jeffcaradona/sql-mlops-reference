-- Create a Running audit row and return its ImportRunId before file I/O.
-- Autocommit makes the row durable even if a later import transaction rolls back.
CREATE PROCEDURE [ops].[StartImportRun]
    @DatasetId int,
    @SourceType varchar(32),
    @SourceReference nvarchar(2048) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @@TRANCOUNT <> 0
        THROW 51001, 'Use autocommit mode.', 1;
    IF NULLIF(TRIM(@SourceType), '') IS NULL
        THROW 51002, 'Source type required.', 1;

    INSERT [ops].[ImportRun] (DatasetId, SourceType, SourceReference)
    VALUES (@DatasetId, TRIM(@SourceType), @SourceReference);

    SELECT CONVERT(bigint, SCOPE_IDENTITY()) AS ImportRunId;
END;
