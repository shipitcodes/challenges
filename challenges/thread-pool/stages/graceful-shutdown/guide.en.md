## Graceful Thread Pool Shutdown

During application teardown, a thread pool must shutdown gracefully: stop accepting new submissions, finish in-flight and enqueued tasks, and join worker threads without task loss.

### Mental Model: Ordered Shutdown Lifecycle

1. `"stop-accepting"`: Refuse new work.
2. `"finish:<id>"`: Drain running tasks first.
3. `"finish:<id>"`: Drain remaining enqueued tasks.
4. `"join-workers"`: Join all worker threads.
5. `lost: []`: Zero task loss.

### Your Goal in this Stage

Emit the ordered shutdown sequence for current running and queued tasks.

#### Input Format

```json
{
  "op": "shutdown",
  "queued": [1, 2],
  "running": [0]
}
```

#### Output Format

```json
{
  "order": [
    "stop-accepting",
    "finish:0",
    "finish:1",
    "finish:2",
    "join-workers"
  ],
  "lost": []
}
```

### Step-by-Step Implementation Guide

1. **Build shutdown timeline**:
   - `"stop-accepting"`
   - Map `running` tasks to `"finish:<id>"`
   - Map `queued` tasks to `"finish:<id>"`
   - `"join-workers"`
2. **Verify no loss**: Set `lost: []`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Drains running before queued tasks.
- ✅ Joins workers at conclusion.
- ✅ Guarantees zero task loss.
