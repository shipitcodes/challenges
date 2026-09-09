## Query Planner (Index Scan vs Full Table Scan)

The query planner inspects query predicates against available schema indices to choose between Index Scan ($O(\log N)$) and Full Table Scan ($O(N)$).

### Mental Model: Plan Selection

1. Inspect WHERE filter column.
2. Check `sqlite_schema` for matching index.
3. Route query to index lookup or table scan.

### Your Goal in this Stage

Determine optimal execution plans for `op: "query-plan"`.

#### Input Format

```json
{
  "op": "query-plan",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "query-plan",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "query-plan"` and `fixture`.
2. **Inspect schema**: Match indexed columns to WHERE predicate.
3. **Select strategy**: Choose Index Scan or Table Scan.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Chooses Index Scan when matching index exists.
- ✅ Falls back to Table Scan otherwise.
