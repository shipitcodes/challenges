## Work-Stealing Architecture

In advanced thread pools (e.g. Tokio, Go runtime, Java ForkJoinPool), each thread possesses a local queue. When a thread runs out of work, it **steals** tasks from the most heavily loaded worker to rebalance execution.

### Mental Model: Victim Selection and Task Transfer

Given an `idleWorker` index and local `queues`:

1. Exclude the requester and queues shorter than two tasks. Choose the longest eligible queue (`stealFrom`), breaking ties by smallest index.
2. Pop the front task from the victim's queue.
3. Transfer the task into `idleWorker`'s queue.
4. Output updated `queueSizes`.

### Your Goal in this Stage

Implement load rebalancing by stealing work for an idle thread.

#### Input Format

```json
{
  "op": "rebalance",
  "queues": [[0, 1, 2], [], [3]],
  "idleWorker": 1
}
```

#### Output Format

```json
{
  "stealFrom": 0,
  "task": 0,
  "queueSizes": [2, 1, 1]
}
```

### Step-by-Step Implementation Guide

1. **Locate victim**: Choose the longest eligible queue using the rules above. If none qualifies, return null selection fields and unchanged sizes.
2. **Shift task**: Remove task from victim and append to idle worker.
3. **Compute lengths**: Get `queueSizes = queues.map(q => q.length)`.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Identifies the most loaded worker.
- ✅ Moves task to idle worker.
- ✅ Accurately computes new queue lengths.

## Selection rules

Exclude `idleWorker` from victims. A victim must have at least two tasks, retaining one for its owner. Choose the longest queue, breaking ties by smallest index. If none qualifies, return `stealFrom: null`, `task: null`, and unchanged sizes. The receiving worker may already have tasks: the field identifies the requester, not necessarily an empty queue. Move the victim’s first task to the receiver’s end. This command models a decision; it does not establish real concurrency.
