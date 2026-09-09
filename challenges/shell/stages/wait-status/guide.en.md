## Process Synchronization and Exit Status (waitpid)

The parent shell waits for child termination and inspects its numeric exit code using `waitpid`.

### Mental Model: Child State Inspection

- Parent calls `waitpid(child_pid, &status, 0)`.
- `WIFEXITED(status)` & `WEXITSTATUS(status)` decode child exit status.

### Your Goal in this Stage

Capture child termination status for `op: "wait-status"`.

#### Input Format

```json
{
  "op": "wait-status",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "wait-status",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "wait-status"` and `fixture`.
2. **Wait on child**: Call `waitpid` and decode exit status.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Blocks until child process exits.
- ✅ Retrieves numeric exit code.
