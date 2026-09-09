## Read Objects (cat-file and Decompression)

The `cat-file` porcelain inspects objects by hash: locates the file on disk, inflates it using zlib, extracts object type and size headers, and retrieves the raw payload.

### Mental Model: Decompression and Header Parsing

1. **File Location**: Reads `.git/objects/<hash[0..2]>/<hash[2..40]>`.
2. **Zlib Inflation**: Inflates raw bytes.
3. **Header Split**:
   - Reads text until space to identify type (`blob`, `tree`, `commit`).
   - Reads ascii length until `\0` null separator byte.
   - Extracts remaining bytes as content.

### Your Goal in this Stage

Implement `op: "cat-file"`, inflating objects and parsing their headers.

#### Input Format

```json
{
  "op": "cat-file",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "cat-file",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "cat-file"` and present `fixture`.
2. **Inflate object**: Unpack zlib bytes from object directory.
3. **Parse header**: Locate null byte `0x00` and separate type/length.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Inflates stored objects via zlib.
- ✅ Parses null-delimited headers.
- ✅ Rejects corrupt or missing objects.
