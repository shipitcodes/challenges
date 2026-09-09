## Single Pipeline (cmd1 | cmd2)

The pipe operator (`|`) connects stdout of a producer process to stdin of a consumer process via an IPC pipe.

### Mental Model: File Descriptor Plumbing

1. Allocate pipe: `pipe(fds)`.
2. Child 1: Redirect stdout to `fds[1]` via `dup2`, close unused ends, exec cmd1.
3. Child 2: Redirect stdin to `fds[0]` via `dup2`, close unused ends, exec cmd2.
4. Parent: Close both pipe ends immediately, wait on both children.

### Your Goal in this Stage

Pipe two commands together for `op: "single-pipe"`.

#### Input Format

```json
{
  "op": "single-pipe",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "single-pipe",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "single-pipe"` and `fixture`.
2. **Wire pipe**: Connect `stdout` to `stdin` with `dup2`.
3. **Close unused fds**: Prevent deadlocks.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Transmits stdout of first command to stdin of second.
- ✅ Closes unused pipe descriptors.
