## Piece Assembly and Integrity Verification (SHA-1)

Pieces are downloaded in smaller blocks specified by byte offset. In this stage, you will assemble blocks and verify their SHA-1 hash.

### Mental Model: Block Splicing and Checksumming

Each block is given as `[offset, blockHex]`:

1. Allocate a byte buffer of `length` bytes.
2. Write each block into its designated `offset`.
3. Compute SHA-1 hex digest over the assembled piece.
4. Match against expected `sha1` (`verified = true`).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "assemble-piece"`, piece `length`, `blocks`, and target `sha1`. Return reconstructed `hex` and `verified` boolean.

#### Input Format

```json
{
  "op": "assemble-piece",
  "length": 6,
  "blocks": [
    [3, "646566"],
    [0, "616263"]
  ],
  "sha1": "1f8ac10f23c5b5bc1167bda84b833e5c057a77d2"
}
```

#### Output Format

```json
{
  "hex": "616263646566",
  "verified": true
}
```

### Step-by-Step Implementation Guide

1. **Allocate buffer**: Size of `length` bytes.
2. **Write blocks**: Splice each block at its specified `offset`.
3. **Compute SHA-1**: Verify match against expected `sha1`.
4. **Emit output**: Print JSON object with `hex` and `verified`.

### Acceptance Criteria

- ✅ Correctly places out-of-order blocks by offset.
- ✅ Computes SHA-1 hash and validates piece integrity.
