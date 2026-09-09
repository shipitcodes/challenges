## Retry Handling and Peer Penalization

When a peer sends corrupt data failing hash verification, the client penalizes the bad peer and reassigns the piece to an alternate candidate.

### Mental Model: Penalization and Fallback Selection

1. The `failedPeer` is added to `penalized`.
2. The first non-penalized peer in `candidates` is chosen.
3. The piece is retried with the selected peer.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "retry"`, `piece`, `failedPeer`, `reason`, and `candidates`. Return alternate `peer` and updated `penalized` list.

#### Input Format

```json
{
  "op": "retry",
  "piece": 2,
  "failedPeer": "a",
  "reason": "hash-mismatch",
  "candidates": ["a", "b"]
}
```

#### Output Format

```json
{
  "peer": "b",
  "penalized": ["a"]
}
```

### Step-by-Step Implementation Guide

1. **Penalize peer**: Add `failedPeer` to `penalized`.
2. **Choose alternative**: Find first candidate not in `penalized`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Penalizes the offending peer.
- ✅ Reassigns to the first eligible candidate.
