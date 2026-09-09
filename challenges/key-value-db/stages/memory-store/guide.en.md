## In-Memory Key-Value Store (Put, Get, Delete)

A key-value engine manages byte-string key and value pairs. In this foundational stage, build an in-memory dictionary handling insertion, retrieval, and deletion.

### Mental Model: Core Operations

- **Put(key, value)**: Binds key to value; overwrites preexisting values.
- **Get(key)**: Fetches value; returns missing indicator if absent.
- **Delete(key)**: Unbinds key idempotently.

### Your Goal in this Stage

Implement `op: "memory-store"` providing read-your-writes in-memory semantics.

#### Input Format

```json
{
  "op": "memory-store",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "memory-store",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "memory-store"` and `fixture`.
2. **Dictionary operations**: Maintain `Map` of key-value associations.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Accurate `put`, `get`, and `delete` semantics.
- ✅ Rejects invalid input with non-zero exit code.
