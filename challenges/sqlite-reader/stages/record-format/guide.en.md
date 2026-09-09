## SQLite Record Format and Serial Types

Each cell in a table leaf stores a serialized record comprising a header of varint **Serial Types** followed by packed column payloads.

### Mental Model: Serial Type Codes

- `0`: NULL.
- `1..6`: 8, 16, 24, 32, 48, 64-bit integers.
- `7`: 64-bit float.
- `8`, `9`: Constants 0 and 1.
- $N \ge 12$ (even): BLOB of $(N-12)/2$ bytes.
- $N \ge 13$ (odd): UTF-8 text of $(N-13)/2$ bytes.

### Your Goal in this Stage

Decode record payloads for `op: "record-format"`.

#### Input Format

```json
{
  "op": "record-format",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "record-format",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "record-format"` and `fixture`.
2. **Decode record header**: Extract varint serial types.
3. **Extract columns**: Read byte payloads matching serial types.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Maps serial type codes to types and lengths.
- ✅ Deserializes text, integers, and null values.
