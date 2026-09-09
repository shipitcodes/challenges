## Structured Diagnostic Reporting

When errors occur during lexing, parsing, or typechecking, the compiler formats deterministic diagnostics reporting line, column, and context.

### Mental Model: Coordinate-Mapped Diagnostics

- Each diagnostic specifies `line`, `column`, and descriptive message.
- Sorted deterministically by source coordinate.

### Your Goal in this Stage

Produce structured diagnostics for `op: "diagnostics"`.

#### Input Format

```json
{
  "op": "diagnostics",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "diagnostics",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "diagnostics"` and `fixture`.
2. **Format errors**: Bind diagnostics to source coordinates.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Emits coordinate-indexed diagnostic reports.
