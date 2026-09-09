## Write Blobs (hash-object and Zlib Storage)

Git stores raw file contents as immutable **blob** objects, uncoupled from filenames and filesystem metadata.

### Mental Model: Header, SHA-1 ID, and Compression

1. **Object Framing**:
   `blob <byte_count>\0<content_bytes>`
2. **Object Hash**:
   40-character hex SHA-1 digest computed over header plus payload.
3. **Storage Layout**:
   - Directory: `.git/objects/<hash[0..2]>/`
   - File: `.git/objects/<hash[0..2]>/<hash[2..40]>`
   - Payload is compressed with standard **zlib (deflate)**.

### Your Goal in this Stage

Handle `op: "hash-object"`, construct the blob framing, compute its SHA-1 hash, and compress it into the object store.

#### Input Format

```json
{
  "op": "hash-object",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "hash-object",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "hash-object"` and presence of `fixture`.
2. **Frame blob**: Prefix content with `blob <size>\0`.
3. **Digest SHA-1**: Compute hex hash.
4. **Store compressed**: Deflate with zlib and write under `.git/objects/XX/...`.
5. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Formats blob header correctly.
- ✅ Computes correct SHA-1 hash.
- ✅ Stores deflated object under `.git/objects/`.
