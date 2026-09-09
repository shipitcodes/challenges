## In-Memory Sparse Index

To avoid full scans, a **Sparse Index** samples keys at regular block intervals (e.g. every 4 KB), recording their file offset.

### Mental Model: Binary Search Bounding

- Samples: `["apple", 0]`, `["mango", 4096]`, `["zebra", 8192]`.
- Searching for `"lemon"` bounds the probe between `"apple"` and `"mango"` (reading only the block at offset 0).

### Your Goal in this Stage

Build and probe sparse index records for `op: "sparse-index"`.

#### Input Format

```json
{
  "op": "sparse-index",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "sparse-index",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "sparse-index"` and `fixture`.
2. **Index construction**: Record key samples and block offsets.
3. **Binary search**: Locate enclosing block range in-memory.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Bounds block locations with in-memory sparse index.
- ✅ Minimizes disk I/O.
