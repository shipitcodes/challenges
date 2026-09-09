## Variable-Length Integers (Varints)

SQLite uses variable-length integers (varints) spanning 1 to 9 bytes to pack integers compactly.

### Mental Model: Varint Bit Stream

- **Bytes 1..8**: High bit (`0x80`) signals continuation; lower 7 bits provide data payload.
- **Byte 9**: Supplies all 8 bits without continuation flag.

### Your Goal in this Stage

Decode 1 to 9 byte varints for `op: "varints"`.

#### Input Format

```json
{
  "op": "varints",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "varints",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "varints"` and `fixture`.
2. **Decode varint**: Shift and accumulate 7 bits per byte, and 8 bits on byte 9.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Accurately decodes 1-9 byte varints.
