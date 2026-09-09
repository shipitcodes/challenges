## SSTable Deserialization (Offsets and Checksums)

Reading keys from SSTables uses byte offsets and block checksum verification to prevent corrupt reads.

### Mental Model: Checksummed Block Probing

1. Seek to target block offset.
2. Verify CRC32 matches stored checksum.
3. Locate key and return associated value.

### Your Goal in this Stage

Seek and verify records in SSTables for `op: "sstable-read"`.

#### Input Format

```json
{
  "op": "sstable-read",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "sstable-read",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "sstable-read"` and `fixture`.
2. **Seek and verify**: Read block by offset, validate CRC32.
3. **Locate key**: Extract value.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves keys from disk SSTables.
- ✅ Detects corrupt blocks via checksums.
