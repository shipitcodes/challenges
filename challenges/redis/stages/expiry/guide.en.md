## Active Expiration Cycle

To avoid leaking memory on keys that are never read again, Redis runs an active expiration cycle that periodically samples keys and purges expired entries.

### Mental Model: Sampling and Purging Expired Keys

In an active maintenance cycle:

1. A sample of candidate keys is inspected.
2. Each key's expiration timestamp is checked against `nowMs`.
3. Keys where `expiresAt <= nowMs` are purged and tracked in `deleted`.
4. Active keys are preserved and tracked in `remaining`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "expire-cycle"`, current clock `nowMs`, key registry `keys`, and the candidate `sample`. Output `deleted` and `remaining` lists.

#### Input Format

```json
{
  "op": "expire-cycle",
  "nowMs": 5000,
  "keys": [
    ["a", 1000],
    ["b", 6000],
    ["c", 4000]
  ],
  "sample": ["a", "b", "c"]
}
```

#### Output Format

```json
{
  "deleted": ["a", "c"],
  "remaining": ["b"]
}
```

### Step-by-Step Implementation Guide

1. **Load key metadata**: Store keys and expiration times.
2. **Process sample**:
   - For each key in `sample`:
     - If `expiresAt <= nowMs`, append to `deleted`.
     - Otherwise, append to `remaining`.
3. **Emit output**: Print JSON object with `deleted` and `remaining`.

### Acceptance Criteria

- ✅ Accurately identifies all expired keys.
- ✅ Preserves active keys.
- ✅ Operates deterministically relative to `nowMs`.
