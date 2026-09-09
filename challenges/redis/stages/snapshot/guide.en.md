## Persistent Snapshots: RDB Filtering and Sorting

Redis achieves data durability through point-in-time memory snapshots (RDB). When taking a snapshot, expired keys must be omitted, and active records serialized deterministically.

### Mental Model: Expiration Filtering and Lexicographical Sorting

When generating a snapshot at virtual clock `nowMs`:

1. Entries are represented as `[key, value, expiresAtMs]`.
2. **Filtering**: If `expiresAtMs !== null` and `expiresAtMs <= nowMs`, the key is expired and must be excluded.
3. **Determinism**: Records must be sorted alphabetically by key name.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "snapshot"`, `nowMs`, and `entries`. Filter expired keys and return sorted active `records`.

#### Input Format

```json
{
  "op": "snapshot",
  "nowMs": 100,
  "entries": [
    ["b", "2", null],
    ["a", "1", 200]
  ]
}
```

#### Output Format

```json
{
  "records": [
    ["a", "1", 200],
    ["b", "2", null]
  ]
}
```

### Step-by-Step Implementation Guide

1. **Validation**: Verify `op === "snapshot"` and valid timestamp.
2. **Filter expired entries**: Exclude any entry where `expiresAt !== null && expiresAt <= nowMs`.
3. **Sort deterministically**: Sort active entries alphabetically by `key` (`entry[0]`).
4. **Emit output**: Print JSON object with `records`.

### Acceptance Criteria

- ✅ Drops expired keys.
- ✅ Preserves active and persistent keys.
- ✅ Sorts records deterministically by key name.
