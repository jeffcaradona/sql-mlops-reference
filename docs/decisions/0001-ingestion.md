# Decision 0001 - Keep the import transaction in SQL Server

## Problem

A retry can arrive after the original database write has succeeded. Operations needs to see both attempts. A later experiment needs one unambiguous reference to the input it used.

## Decision

Node.js handles the file, validates measurements and computes SHA-256 over its original bytes. SQL Server allocates version numbers and enforces uniqueness within each logical dataset. The CLI calls stored procedures in autocommit mode.

1. Register or retrieve the logical dataset and open an audit row.
2. Send the digest and validated observations as a table-valued parameter.
3. In one transaction, associate the attempt with an existing version or insert a new version with its observations. Update the attempt and commit.
4. On a caught import error, roll back the data transaction and record the failure separately. File errors can also be recorded by the CLI after the audit row opens.

## Trade-offs

This design keeps a batch in memory and suits small exports. Different byte encodings of identical measurements can create separate versions. The database trusts the digest supplied by the client. Preserve original files for reproducibility. An interrupted connection may require manual review of a Running attempt.

The next step is to profile time gaps and partial windows before fitting a forecast. SQL is the first choice for calculations over rows. Node.js can handle iterative calculations or expose an API. A Java service can join if a future model needs a specific library.
