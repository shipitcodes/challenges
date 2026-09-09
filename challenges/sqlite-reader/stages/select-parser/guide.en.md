## SELECT Query Parser

Parse simple SQL queries: `SELECT col1, col2 FROM table WHERE col = 'value'`.

### Mental Model: Query AST Components

- Target projections (`col1, col2` or `*`).
- Source table name.
- Optional `WHERE` equality predicate.

### Your Goal in this Stage

Extract query components for `op: "select-parser"`.

#### Input Format

```json
{
  "op": "select-parser",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "select-parser",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "select-parser"` and `fixture`.
2. **Parse SQL tokens**: Separate columns, table, and WHERE filter.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Parses projection list and source table.
- ✅ Extracts WHERE predicate.
