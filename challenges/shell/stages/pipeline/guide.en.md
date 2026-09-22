## Chained Multi-Stage Pipelines

Arbitrary command pipelines (`cmd1 | cmd2 | ... | cmdN`) chain $N$ processes using $N-1$ pipes.

### Mental Model: Pipe Array Topology

- For command $i$:
  - If $i > 0$: connect stdin to `pipes[i-1][0]`.
  - If $i < N-1$: connect stdout to `pipes[i][1]`.
- Children and parent close all unneeded pipe descriptors.

### Your Goal in this Stage

Execute arbitrary-length pipelines for `op: "pipeline"`.

#### Input Format

```json
{
  "op": "pipeline",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "pipeline",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "pipeline"` and `fixture`.
2. **Allocate $N-1$ pipes**: Route stdio along chain.
3. **Close all spare descriptors**: Avoid EOF deadlocks.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Chains $N \ge 3$ commands in series.
- ✅ Reaps all child processes.
