## Concurrent clients

Production HTTP servers handle many client connections concurrently using worker pools while capping concurrency to safeguard system resources.

### Mental Model: Simulating a Worker Pool

Consider a server with `limit = 2` workers and three tasks lasting `[3, 1, 1]`:

1. At time $t=0$: Worker 1 picks task 0 (duration 3). Worker 2 picks task 1 (duration 1). Start order: `[0, 1]`.
2. At time $t=1$: Task 1 finishes. Worker 2 becomes free and picks task 2 (duration 1). Start order: `[0, 1, 2]`.
3. At time $t=2$: Task 2 finishes.
4. At time $t=3$: Task 0 finishes. Finish order: `[1, 2, 0]`.
5. Max active concurrent tasks: 2.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "schedule"`, concurrency `limit`, and task `durations`. Simulate task scheduling and output `startOrder`, `finishOrder`, and `maxActive`.

#### Input Format

```json
{
  "op": "schedule",
  "limit": 2,
  "durations": [3, 1, 1]
}
```

#### Output Format

```json
{
  "startOrder": [0, 1, 2],
  "finishOrder": [1, 2, 0],
  "maxActive": 2
}
```

### Step-by-Step Implementation Guide

1. **Parameter validation**:
   - `limit` must be an integer $> 0$.
   - Each value in `durations` must be $> 0$.
   - If `limit <= 0`, if any duration is negative or zero, write `error` to stderr and exit with code 1.
2. **Simulation loop**:
   - Maintain active worker slots tracking `{ id, finishTime }`.
   - Maintain a FIFO queue of task indices `0, 1, ..., n-1`.
   - As workers finish, record task indices into `finishOrder` and dispatch queued tasks.
   - Resolve ties deterministically by lower task ID.
   - Record `maxActive` as the peak count of active workers (`Math.min(limit, durations.length)`).
3. **Emit output**: Output compact JSON with `startOrder`, `finishOrder`, and `maxActive`.

### Acceptance Criteria

- ✅ Simulates exact task finish order according to durations.
- ✅ Correctly enforces maximum active worker limit.
- ✅ Rejects invalid limits or negative/zero durations with exit code 1 and stderr `error`.
