## Output Redirection (> and >>)

Output redirection channels stdout to filesystem files in either overwrite (`>`) or append (`>>`) mode.

### Mental Model: File Opening Modes

- `>`: `O_WRONLY | O_CREAT | O_TRUNC`.
- `>>`: `O_WRONLY | O_CREAT | O_APPEND`.
- Child binds target fd to `STDOUT_FILENO` via `dup2`.

### Your Goal in this Stage

Redirect command stdout to files for `op: "output-redirection"`.

#### Input Format

```json
{
  "op": "output-redirection",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "output-redirection",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "output-redirection"` and `fixture`.
2. **Open file**: Apply `O_TRUNC` or `O_APPEND`.
3. **Redirect**: Bind file descriptor to stdout with `dup2`.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Supports both overwrite and append redirection.
