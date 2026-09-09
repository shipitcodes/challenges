## Crash Recovery (WAL Replay)

During startup, the engine replays the WAL to reconstruct in-memory state, discarding partial/truncated records left by ungraceful shutdowns.

### Mental Model: Fault-Tolerant Replay

1. Scan WAL sequentially from offset 0.
2. Verify CRC32 for each record.
3. Re-apply valid operations.
4. When encountering a truncated tail at EOF, halt replay cleanly.

### Your Goal in this Stage

Reconstruct state from WAL logs for `op: "wal-recovery"`.

#### Input Format

```json
{
  "op": "wal-recovery",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "wal-recovery",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "wal-recovery"` and `fixture`.
2. **Replay loop**: Read records, check CRCs, apply mutations.
3. **Handle partial tail**: Gracefully ignore unchecksummed tail bytes.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Recovers database state accurately.
- ✅ Handles truncated crash tails safely.
