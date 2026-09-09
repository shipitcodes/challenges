## Download Scheduling and Peer Dispatch

Clients schedule downloads to optimize swarm throughput. In this stage, you will assign pending pieces to capable peers while respecting a maximum workload limit per peer (`maxPerPeer`).

### Mental Model: Deterministic Dispatch

1. Iterate pieces in requested order.
2. Assign each piece to the first candidate peer possessing the piece whose active count is below `maxPerPeer`.
3. Unassigned pieces collect in `pending`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "schedule"`, `pieces`, peer availability `peers`, and `maxPerPeer`. Output `assignments` and `pending` pieces.

#### Input Format

```json
{
  "op": "schedule",
  "pieces": [0, 1, 2],
  "peers": [
    ["a", [0, 2]],
    ["b", [1, 2]]
  ],
  "maxPerPeer": 1
}
```

#### Output Format

```json
{
  "assignments": [
    ["a", 0],
    ["b", 1]
  ],
  "pending": [2]
}
```

### Step-by-Step Implementation Guide

1. **Track peer load**: Maintain active counts per peer.
2. **Dispatch pieces**:
   - Match each piece with the first eligible peer possessing it.
   - If found, increment peer load and record assignment.
   - If not found, append piece to `pending`.
3. **Emit output**: Print JSON with `assignments` and `pending`.

### Acceptance Criteria

- ✅ Honors `maxPerPeer` limits.
- ✅ Records unassigned pieces into `pending`.
