-- Run with read access in the demo database.
IF DB_NAME() <> N'SqlMlopsDemo'
    THROW 51020, 'Connect to SqlMlopsDemo first.', 1;

SELECT r.ImportRunId, r.[Status], r.DatasetVersionId, v.VersionNumber,
       r.RowsRead, r.RowsImported, r.RowsRejected, r.ErrorMessage
FROM [ops].[ImportRun] AS r
JOIN [data].[Dataset] AS d ON d.DatasetId = r.DatasetId
-- Keep failed attempts visible even when no version was created.
LEFT JOIN [data].[DatasetVersion] AS v ON v.DatasetVersionId = r.DatasetVersionId
WHERE d.[Name] = N'proxmox-cpu-utilization'
  AND r.SourceReference = N'synthetic.csv'
ORDER BY r.ImportRunId;

-- Aggregate observations independently of attempts so retries cannot multiply counts.
SELECT v.DatasetVersionId, v.VersionNumber, c.[Host], COUNT_BIG(*) AS Observations,
       MIN(c.ObservedAtUtc) AS FirstUtc, MAX(c.ObservedAtUtc) AS LastUtc
FROM [data].[DatasetVersion] AS v
JOIN [data].[Dataset] AS d ON d.DatasetId = v.DatasetId
JOIN [proxmox].[CpuUtilization] AS c ON c.DatasetVersionId = v.DatasetVersionId
WHERE d.[Name] = N'proxmox-cpu-utilization'
  AND v.SourceReference = N'synthetic.csv'
GROUP BY v.DatasetVersionId, v.VersionNumber, c.[Host]
ORDER BY v.VersionNumber, c.[Host];
