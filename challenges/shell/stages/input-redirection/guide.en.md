## Input Redirection (< and Combined Redirections)

The `<` operator rebinds stdin to read from an existing file, combining cleanly with output redirection (`cmd < in.txt > out.txt`).

### Mental Model: Read-Only Rebinding

1. Open file with `O_RDONLY`.
2. If missing, fail with error message.
3. Bind fd to `STDIN_FILENO` with `dup2`.

### Your Goal in this Stage

Support input redirection for `op: "input-redirection"`.

#### Input Format

```json
{
  "op": "input-redirection",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "input-redirection",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "input-redirection"` and `fixture`.
2. **Open and redirect**: Bind file to stdin.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Redirects stdin from files.
- ✅ Handles combined input and output redirects.
