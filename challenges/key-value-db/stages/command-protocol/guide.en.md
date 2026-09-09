## Command Protocol (Standard IO Dispatch)

Expose a deterministic command-line / stdio interface receiving JSON commands and responding with structured results.

### Mental Model: Protocol Router

- Decode commands from stdin.
- Validate payload structure and parameter completeness.
- Route to engine core and serialize responses.

### Your Goal in this Stage

Implement the command adapter for `op: "command-protocol"`.

#### Input Format

```json
{
  "op": "command-protocol",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "command-protocol",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "command-protocol"` and `fixture`.
2. **Dispatch**: Route recognized requests.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Processes JSON commands over stdin.
- ✅ Handles unknown commands with stderr error.
