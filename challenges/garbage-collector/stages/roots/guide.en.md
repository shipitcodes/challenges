## GC Root Identification

The GC needs to know where to begin object tracing. **GC Roots** are stack or global pointers referencing starting addresses of valid heap objects.

### Mental Model: Candidate Address Validation

Candidate values found on the thread stack can be arbitrary numbers or valid pointers. A candidate is a root if and only if it matches the starting address (`at`) of an allocated heap block.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "roots"`, `heap: [[start, size], ...]`, and `candidates`. Filter and return valid `roots`.

#### Input Format

```json
{
  "op": "roots",
  "heap": [
    [0, 16],
    [16, 16]
  ],
  "candidates": [0, 7, 16, 99]
}
```

#### Output Format

```json
{
  "roots": [0, 16]
}
```

### Step-by-Step Implementation Guide

1. **Index valid starts**: Build a set of starting addresses from `heap`.
2. **Filter candidates**: Retain only candidates present in the set.
3. **Emit output**: Print JSON with `roots`.

### Acceptance Criteria

- ✅ Keeps only addresses matching object boundaries.
- ✅ Filters interior and out-of-heap pointers.
