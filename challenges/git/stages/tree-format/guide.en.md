## Git Tree Object Format

A **tree** object represents a filesystem directory, mapping filenames to child blob/tree SHA-1 hashes and permission modes.

### Mental Model: Binary Tree Entries

1. **Header**: `tree <total_payload_bytes>\0`
2. **Entry Record**:
   - File mode in octal text (e.g. `100644` regular, `100755` executable, `40000` directory).
   - Space separator ` `.
   - Filename string.
   - Null byte `\0`.
   - **20 raw binary bytes** of the SHA-1 hash (not 40 hex characters).
3. **Sort Order**: Entries sort by byte order of entry names.

### Your Goal in this Stage

Encode and validate binary Git tree structures for `op: "tree-format"`.

#### Input Format

```json
{
  "op": "tree-format",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "tree-format",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Ensure `op === "tree-format"` and `fixture`.
2. **Construct binary entries**:
   - Write mode and name ending in `\0`.
   - Append 20 raw bytes of SHA-1 digest.
3. **Enforce ordering**: Order entries canonically.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Encodes mode, name, null byte, and 20-byte raw SHA-1.
- ✅ Sorts tree entries canonically.
