## Sweep Phase

Following the mark phase, the sweep phase linearly walks the heap:

- Objects with `marked === true` remain in `live`.
- Unmarked objects (`marked === false`) are dead; their spans are collected into `free: [[start, size], ...]`.

### Mental Model: Partitioning Live vs Dead

Objects arrive as `[at, marked, size]`:

- Marked entries contribute their address to `live`.
- Unmarked entries contribute their `[at, size]` block to `free`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "sweep"` and `objects`. Output `live` and `free`.

#### Input Format

```json
{
  "op": "sweep",
  "objects": [
    [0, true, 16],
    [16, false, 8],
    [24, true, 8]
  ]
}
```

#### Output Format

```json
{
  "live": [0, 24],
  "free": [[16, 8]]
}
```

### Step-by-Step Implementation Guide

1. **Initialize lists**: `live = []`, `free = []`.
2. **Scan entries**: Partition on `marked` boolean flag.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Keeps marked objects in `live`.
- ✅ Reclaims dead objects into `free` blocks.
