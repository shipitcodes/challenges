## Backpressure and Bounded Queue Limits

Unbounded queues risk OutOfMemory failures when ingestion outpaces processing. **Backpressure** bounds queue depth to `capacity`, rejecting submissions when saturated.

### Mental Model: Queue Admission Policy

- If `queued < capacity`: accept task (`{"accepted": true}`).
- If `queued >= capacity`: reject submission (`{"accepted": false, "reason": "full"}`).

### Your Goal in this Stage

Evaluate whether an incoming submission is admitted or rejected under backpressure.

#### Input Format

```json
{
  "op": "try-submit",
  "capacity": 2,
  "queued": 2
}
```

#### Output Format

```json
{
  "accepted": false,
  "reason": "full"
}
```

### Step-by-Step Implementation Guide

1. **Check saturation**: Compare `queued` against `capacity`.
2. **Formulate response**: Return `accepted: true` or `accepted: false` with `reason: "full"`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Admits tasks below capacity.
- ✅ Enforces backpressure when queue is full.
