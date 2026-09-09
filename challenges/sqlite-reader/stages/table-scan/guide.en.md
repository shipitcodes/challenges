## Full Table Scan and Filtering

Executing a query without indices scans all leaf pages of the table B-tree, decoding records and applying WHERE filters.

### Mental Model: B-Tree Traversal

Traverse tree from root page to all leaf pages (`0x0d`), decoding records and filtering matching rows.

### Your Goal in this Stage

Execute table scans for `op: "table-scan"`.

#### Input Format

```json
{
  "op": "table-scan",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "table-scan",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "table-scan"` and `fixture`.
2. **Traverse table leaves**: Decode records across table pages.
3. **Filter and project**: Evaluate WHERE condition.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Scans all table leaf records.
- ✅ Evaluates WHERE clauses.
