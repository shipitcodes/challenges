## Critical Sections and Mutex Protection

A **Mutex** serializes access to shared structures. High-performance concurrency requires minimizing critical section duration: never hold a lock while executing arbitrary user task workloads.

### Mental Model: Locked vs Unlocked Operations

- **Locked (Critical Section)**:
  - `"dequeue"`: Pop task from shared queue structure.
  - `"state-update"`: Mutate shared pool bookkeeping counters.
- **Unlocked (Parallel Execution)**:
  - `"execute"`: Running the user task logic in parallel across threads.

### Your Goal in this Stage

Declare the correct critical section boundary classification.

#### Input Format

```json
{
  "op": "critical-sections",
  "tasks": 3
}
```

#### Output Format

```json
{
  "locked": ["dequeue", "state-update"],
  "unlocked": ["execute"]
}
```

### Step-by-Step Implementation Guide

1. **Assemble boundaries**:
   - `locked: ["dequeue", "state-update"]`
   - `unlocked: ["execute"]`
2. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Shields queue mutations inside mutex.
- ✅ Releases mutex during task execution.
