-- Grant the importer access through procedures. Shared schema ownership
-- lets those procedures write the tables without direct DML grants to this role.
-- The table parameter requires both EXECUTE and REFERENCES on its type.
-- Each grant has its own batch for the SQL database project.
GRANT EXECUTE ON OBJECT::[data].[RegisterDataset]
    TO [mlops_ingestion];
GO

GRANT EXECUTE ON OBJECT::[ops].[StartImportRun]
    TO [mlops_ingestion];
GO

GRANT EXECUTE ON OBJECT::[ops].[FailImportRun]
    TO [mlops_ingestion];
GO

GRANT EXECUTE ON OBJECT::[proxmox].[ImportCpuUtilization]
    TO [mlops_ingestion];
GO

GRANT EXECUTE ON TYPE::[proxmox].[CpuUtilizationInput]
    TO [mlops_ingestion];
GO

GRANT REFERENCES ON TYPE::[proxmox].[CpuUtilizationInput]
    TO [mlops_ingestion];
GO
