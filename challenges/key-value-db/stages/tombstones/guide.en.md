## Tombstone Lifecycle and Safe Purging

Tombstones must persist across intermediate SSTables to prevent deleted keys from resurfacing, but must eventually be purged during bottom-level compaction to reclaim space.

### Mental Model: Safe Purging Invariant

A tombstone can only be discarded once it reaches the deepest level of the LSM tree, where no older versions can possibly exist below it.

### Your Goal in this Stage

Manage persistent deletion markers for `op: "tombstones"`.

#### Input Format

```json
{
  "op": "tombstones",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "tombstones",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "tombstones"` and `fixture`.
2. **Propagate tombstones**: Maintain markers through flushes and intermediate compactions.
3. **Purge at bottom tier**: Drop tombstone only when lower levels contain no prior versions.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Prevents deleted records from resurfacing.
- ✅ Reclaims space at deepest compaction tier.
