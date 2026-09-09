## Page Access and Offsets

SQLite partitions the database file into fixed-size 1-indexed pages.

### Mental Model: 1-Indexed Page Math

$$\text{Disk Offset} = (N - 1) \times \text{page\_size}$$

- **Page 1**: Starts at byte 0, with first 100 bytes reserved for file header.
- **Pages $N \ge 2$**: Starts at $(N - 1) \times \text{page\_size}$.

### Your Goal in this Stage

Access database pages safely by 1-indexed number for `op: "page-access"`.

#### Input Format

```json
{
  "op": "page-access",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "page-access",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "page-access"` and `fixture`.
2. **Page offset calculation**: Map page $N$ to byte offset $(N-1) \times \text{page\_size}$.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Computes accurate byte offsets for 1-indexed pages.
