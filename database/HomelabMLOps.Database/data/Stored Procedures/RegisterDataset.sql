-- Resolve a logical dataset by name and return its DatasetId.
-- The first caller supplies the description. Retries preserve that description.
CREATE PROCEDURE [data].[RegisterDataset]
    @Name nvarchar(128),
    @Description nvarchar(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET XACT_ABORT ON;
    SET @Name = TRIM(@Name);
    IF NULLIF(@Name, N'') IS NULL
        THROW 51000, 'Dataset name is required.', 1;
    DECLARE @Id int;
    BEGIN TRANSACTION;
    -- Hold the name lookup through the insert, including the missing-key range.
    -- Two callers registering a new name must agree on one identity.
    SELECT @Id = DatasetId FROM [data].[Dataset] WITH (UPDLOCK, HOLDLOCK)
    WHERE [Name] = @Name;

    IF @Id IS NULL
    BEGIN
        INSERT [data].[Dataset] ([Name], [Description]) VALUES (@Name, @Description);
        SET @Id = CONVERT(int, SCOPE_IDENTITY());
    END;
    COMMIT TRANSACTION;

    SELECT @Id AS DatasetId;
END;
