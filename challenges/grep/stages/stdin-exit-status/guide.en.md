## Standard grep Exit Codes

In Unix, grep's exit code is essential for shell scripting:

- `0`: One or more matches found.
- `1`: Valid search executed, but zero matches found.
- `2` (or process error exit): Syntax or runtime error.

### Mental Model: Distinguishing No Matches from Failures

An empty match list is not an error; it is a valid search yielding zero matches (`exit: 1`). A malformed JSON payload, however, represents a runtime error that must fail the process with diagnostic output.

### Your Goal in this Stage

Handle standard Unix exit codes for empty search results and invalid input structures.

#### Input Format

```json
{
  "op": "search",
  "pattern": "x",
  "text": "a\nb\n"
}
```

#### Output Format

```json
{
  "matches": [],
  "exit": 1
}
```

### Step-by-Step Implementation Guide

1. **Validate inputs**: On missing fields or corrupt JSON, write `error` to stderr and terminate with non-zero exit status.
2. **Execute line search**: Scan lines against `pattern`.
3. **Format exit field**:
   - Matches found: `exit = 0`.
   - Zero matches: `matches = []`, `exit = 1`.
4. **Emit output**: Print JSON to stdout.

### Acceptance Criteria

- ✅ Sets `exit: 1` with empty matches when no lines match.
- ✅ Rejects corrupt inputs with non-zero exit code and stderr `error`.
