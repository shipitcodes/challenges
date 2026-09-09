## Shared Queue Race Condition Avoidance

When multiple worker threads concurrently pop from a shared queue, race conditions can cause double-claiming or dropped tasks unless synchronized atomically.

### Mental Model: Atomic Dequeue

- Items sit in `items: [0, 1, 2]` with competing `workers`.
- Synchronization ensures every item is claimed once and duplicates remain empty.

### Your Goal in this Stage

Simulate safe shared dequeue without race duplicates.

#### Input Format

```json
{
  "op": "dequeue",
  "items": [0, 1, 2],
  "workers": 4
}
```

#### Output Format

```json
{
  "claimed": [0, 1, 2],
  "duplicates": []
}
```

### Step-by-Step Implementation Guide

1. **Atomic pop**: Transfer items to `claimed` list.
2. **Validate uniqueness**: Verify no task ID duplicates.
3. **Emit output**: Print JSON with `claimed` and `duplicates: []`.

### Acceptance Criteria

- ✅ Claims all items in FIFO order.
- ✅ Emits empty `duplicates` list.
