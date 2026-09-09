## Collection Trigger Heuristics

Running GC on every allocation causes prohibitive overhead. Garbage collection triggers only when heap saturation reaches a threshold (e.g. 80% capacity).

### Mental Model: Trigger Condition and Reclaimed Bytes

- **Trigger evaluation**:
  `usage = allocated / capacity`
  If `usage >= threshold`, `collect = true`.
- **Reclaimed memory**:
  `reclaimed = allocated - liveAfter`

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "trigger"`, `allocated`, `capacity`, `threshold`, and `liveAfter`. Output GC trigger metrics.

#### Input Format

```json
{
  "op": "trigger",
  "allocated": 90,
  "capacity": 100,
  "threshold": 0.8,
  "liveAfter": 40
}
```

#### Output Format

```json
{
  "collect": true,
  "reclaimed": 50,
  "nextThreshold": 0.8
}
```

### Step-by-Step Implementation Guide

1. **Evaluate ratio**: Compare `allocated / capacity` against `threshold`.
2. **Compute reclaimed**: Calculate delta between allocated and surviving live bytes.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Triggers when usage reaches threshold.
- ✅ Calculates reclaimed memory correctly.
