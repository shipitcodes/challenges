## Bloom Filter (Zero False-Negative Probing)

A **Bloom Filter** is a space-efficient probabilistic structure that tests whether a key definitely does not exist in an SSTable, skipping disk I/O.

### Mental Model: Probabilistic Bitset

- $m$-bit array with $k$ independent hash functions.
- If **any** computed hash bit is 0: the key is **guaranteed absent** from the SSTable (0% false negatives).
- If all bits are 1: the key is likely present; proceed to disk lookup.

### Your Goal in this Stage

Implement Bloom filter evaluation for `op: "bloom-filter"`.

#### Input Format

```json
{
  "op": "bloom-filter",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "bloom-filter",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "bloom-filter"` and `fixture`.
2. **Bitset operations**: Map keys across $k$ hash bit offsets.
3. **Probe**: Skip SSTable on bit mismatch.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Zero false negatives guaranteed.
- ✅ Skips absent keys before disk reads.
