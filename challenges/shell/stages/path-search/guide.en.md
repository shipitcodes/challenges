## Executable PATH Resolution

Resolving command names (e.g. `cat`) traverses colon-delimited directories in `$PATH` checking execution permissions.

### Mental Model: Directory Candidate Walk

1. If command contains slash `/`, bypass `PATH` and probe directly.
2. Otherwise, split `$PATH` by `:`.
3. Probe candidate paths with `access(path, X_OK)`.
4. If missing across all directories, yield `command not found` (exit code 127).

### Your Goal in this Stage

Implement PATH lookup for `op: "path-search"`.

#### Input Format

```json
{
  "op": "path-search",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "path-search",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "path-search"` and `fixture`.
2. **Scan PATH**: Check executable permissions across candidate paths.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves commands across `$PATH` directories.
