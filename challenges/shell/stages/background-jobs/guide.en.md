## Background Jobs and Zombie Reaping (waitpid WNOHANG)

Appending `&` runs commands in the background without blocking the shell REPL. Completed background children are reaped asynchronously using `waitpid(-1, &status, WNOHANG)`.

### Mental Model: Job Table and Non-Blocking Reaping

1. Non-blocking launch: Shell forks child, records `[job_id, pid]`, and resumes prompt immediately.
2. Zombie prevention: Shell calls `waitpid(-1, &status, WNOHANG)` to reap finished background processes.

### Your Goal in this Stage

Support background execution and non-blocking reaping for `op: "background-jobs"`.

#### Input Format

```json
{
  "op": "background-jobs",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "background-jobs",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "background-jobs"` and `fixture`.
2. **Background execution**: Return prompt immediately on `&`.
3. **Reap zombies**: Poll `waitpid(-1, &status, WNOHANG)`.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Launches background jobs with `&`.
- ✅ Prevents zombie process accumulation.
