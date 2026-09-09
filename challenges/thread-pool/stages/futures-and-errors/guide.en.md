## Futures and Error Propagation (Join)

Asynchronous execution yields **Futures**. If an individual task throws an exception, the thread pool must capture the error without terminating the worker thread.

### Mental Model: Success/Failure Partitioning

Tasks conclude with `outcomes: [[id, status, payload], ...]`:

- `"ok"` maps to `results: [[id, payload], ...]`.
- `"error"` maps to `errors: [[id, errorMessage], ...]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "join"` and `outcomes`. Separate successes and errors.

#### Input Format

```json
{
  "op": "join",
  "outcomes": [
    [0, "ok", 4],
    [1, "error", "boom"]
  ]
}
```

#### Output Format

```json
{
  "results": [[0, 4]],
  "errors": [[1, "boom"]]
}
```

### Step-by-Step Implementation Guide

1. **Initialize lists**: `results = []`, `errors = []`.
2. **Partition outcomes**: By `status` flag.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Captures task failures cleanly.
- ✅ Partitions results and errors into distinct arrays.
