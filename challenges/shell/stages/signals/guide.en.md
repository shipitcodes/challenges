## Signal Handling and Terminal Control (SIGINT & SIGTSTP)

Pressing `Ctrl-C` (`SIGINT`) must terminate the active foreground job rather than killing the shell itself.

### Mental Model: Signal Isolation

- Shell ignores or traps `SIGINT`.
- Child processes restore default signal dispositions (`SIG_DFL`) before calling `exec`.

### Your Goal in this Stage

Isolate signals to foreground jobs for `op: "signals"`.

#### Input Format

```json
{
  "op": "signals",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "signals",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "signals"` and `fixture`.
2. **Configure signals**: Trap SIGINT in parent shell; restore in children.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Keeps shell alive when receiving SIGINT.
