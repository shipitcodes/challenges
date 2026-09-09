## Write-Ahead Log (WAL Persistence)

To survive power losses and crashes, a **Write-Ahead Log** records mutations to an append-only disk log prior to updating in-memory structures.

### Mental Model: Append-Only Binary Records

Each WAL entry packs:

1. Operation type (`PUT` or `DELETE`).
2. Key length and Value length.
3. Payload bytes.
4. CRC32 checksum protecting against corruption.

### Your Goal in this Stage

Append mutations to disk log for `op: "write-ahead-log"`.

#### Input Format

```json
{
  "op": "write-ahead-log",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "write-ahead-log",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "write-ahead-log"` and `fixture`.
2. **Frame WAL record**: Pack type, lengths, payload, and CRC32.
3. **Append to log**: Write bytes to WAL file.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Appends mutations with checksums.
- ✅ Preserves operation sequence.
