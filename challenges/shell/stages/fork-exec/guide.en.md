## Process Creation (fork and exec)

POSIX shells spawn programs via the **fork-exec** pattern, ensuring the shell process itself remains alive.

### Mental Model: Clone and Replace

1. `fork()`: Clones shell; returns child PID to parent, and 0 to child.
2. `execvp()`: Replaces child address space with the target executable.

### Your Goal in this Stage

Spawn child processes for `op: "fork-exec"`.

#### Input Format

```json
{
  "op": "fork-exec",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "fork-exec",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "fork-exec"` and `fixture`.
2. **Fork and execute**: Call `fork()`, and call `exec` inside child.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Spawns child processes using fork and exec.
