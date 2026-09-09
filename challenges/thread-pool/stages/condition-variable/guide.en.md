## Condition Variables (Wait / Notify Scheduling)

Idle worker threads should sleep on a **Condition Variable** rather than spin in busy-wait loops consuming CPU cycles.

### Mental Model: Proportional Wakeup Heuristic

Given `waiting` sleeping threads and `enqueued` incoming tasks:

- **Notify count**: Awaken only as many threads as there are tasks to consume:
  `notify = Math.min(waiting, enqueued)`
- **Runnable threads**: `runnable = notify`
- **Remaining sleeping threads**: `stillWaiting = waiting - notify`

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "wake-plan"`, `waiting`, and `enqueued`. Output the wakeup distribution.

#### Input Format

```json
{
  "op": "wake-plan",
  "waiting": 3,
  "enqueued": 2
}
```

#### Output Format

```json
{
  "notify": 2,
  "runnable": 2,
  "stillWaiting": 1
}
```

### Step-by-Step Implementation Guide

1. **Compute notification count**: `notify = Math.min(waiting, enqueued)`.
2. **Compute remaining**: `stillWaiting = waiting - notify`.
3. **Emit output**: Print JSON with `notify`, `runnable`, and `stillWaiting`.

### Acceptance Criteria

- ✅ Prevents thundering herds by sizing wakeups to available work.
- ✅ Computes correct thread states.
