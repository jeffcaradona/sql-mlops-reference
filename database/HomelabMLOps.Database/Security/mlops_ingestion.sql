-- Assign environment-specific users after deployment. The project owns
-- the database role and its grants. Credentials stay outside the project.
CREATE ROLE [mlops_ingestion]
    AUTHORIZATION [dbo];
