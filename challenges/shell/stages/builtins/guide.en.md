## Shell Built-in Commands (cd, pwd, exit)

Commands altering shell process state cannot run in a child fork and must execute directly in the parent process.

### Mental Model: Pre-Fork Interception

Before `fork()`, check if `argv[0]` matches a builtin:

- `cd`: Mutates working directory via `chdir()`.
- `pwd`: Queries active directory via `getcwd()`.
- `exit`: Terminates the shell process.

### Your Goal in this Stage

Execute built-in commands for `op: "builtins"`.

#### Input Format

```json
{
  "op": "builtins",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "builtins",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "builtins"` and `fixture`.
2. **Execute builtins**: Implement `cd`, `pwd`, and `exit` in parent.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Changes working directory via `cd`.
- ✅ Runs builtins without spawning child processes.
