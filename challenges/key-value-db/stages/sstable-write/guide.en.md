## SSTable Serialization (Writing Immutable SSTables)

When the Memtable reaches capacity, it flushes to an immutable on-disk file: the **Sorted String Table (SSTable)**.

### Mental Model: Sequential Disk Layout

1. Iterate Memtable in sorted key order.
2. Append records: `[key_len, key, val_len, value]`.
3. Mark SSTable file as immutable.
4. Reset memtable.

### Your Goal in this Stage

Flush sorted entries into immutable SSTables for `op: "sstable-write"`.

#### Input Format

```json
{
  "op": "sstable-write",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "sstable-write",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "sstable-write"` and `fixture`.
2. **Sequential flush**: Write sorted records to disk.
3. **Seal file**: Ensure immutability.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Flushes sorted keys sequentially.
- ✅ Creates immutable SSTables.
