## Read Trees (Tree Deserialization)

Reading a tree object reconstructs directory hierarchies from raw binary records into programmatic representations.

### Mental Model: Binary Entry Unpacking

1. Inflate tree object using zlib.
2. Iterate through binary entries:
   - Read octal mode until space.
   - Read path name until `\0`.
   - Read 20 raw bytes and convert to 40-character hex SHA-1.
3. Differentiate between subtrees (`40000`) and blobs (`100644` / `100755`).

### Your Goal in this Stage

Implement tree record parsing for `op: "read-tree"`.

#### Input Format

```json
{
  "op": "read-tree",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "read-tree",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "read-tree"` and `fixture`.
2. **Inflate tree**: Read and decompress object payload.
3. **Loop over entries**: Parse mode, filename, and 20-byte hash.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Correctly parses binary tree records.
- ✅ Formats 20-byte binary digests into 40-character hex strings.
