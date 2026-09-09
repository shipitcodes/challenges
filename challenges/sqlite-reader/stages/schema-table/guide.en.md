## Schema Table Parsing (sqlite_schema)

Page 1 houses the `sqlite_schema` system table containing metadata for all tables and indices.

### Mental Model: Schema Columns

Each record defines:

- `type`: `"table"` or `"index"`.
- `name`: Target identifier.
- `tbl_name`: Parent table name.
- `rootpage`: Root page number where the table B-tree starts.
- `sql`: `CREATE TABLE ...` SQL definition.

### Your Goal in this Stage

Extract table metadata from `sqlite_schema` for `op: "schema-table"`.

#### Input Format

```json
{
  "op": "schema-table",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "schema-table",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "schema-table"` and `fixture`.
2. **Parse page 1**: Read schema table records and identify root pages.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Reads table names and rootpage offsets.
