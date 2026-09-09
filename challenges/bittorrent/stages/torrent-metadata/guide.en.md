## Torrent Metadata and Piece Layout

Torrents partition a file into fixed-size chunks called pieces (`pieceLength`). The final piece takes the remainder. Every piece is guarded by a 20-byte (40-hex-character) SHA-1 hash.

### Mental Model: Chunking and SHA-1 Hashes

Given file size 10 and `pieceLength = 4`:

- Piece 0: 4 bytes
- Piece 1: 4 bytes
- Piece 2: 2 bytes
- Lengths array: `[4, 4, 2]`.
- `piecesHex` strings together 40-character SHA-1 hex digests.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "piece-layout"`, `length`, `pieceLength`, and `piecesHex`. Return individual `pieceLengths` and split `pieceHashes`.

#### Input Format

```json
{
  "op": "piece-layout",
  "length": 10,
  "pieceLength": 4,
  "piecesHex": "000000000000000000000000000000000000000011111111111111111111111111111111111111112222222222222222222222222222222222222222"
}
```

#### Output Format

```json
{
  "pieceLengths": [4, 4, 2],
  "pieceHashes": [
    "0000000000000000000000000000000000000000",
    "1111111111111111111111111111111111111111",
    "2222222222222222222222222222222222222222"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Calculate piece sizes**: Distribute `length` across chunks of size `pieceLength`.
2. **Chunk SHA-1 hashes**: Slice `piecesHex` in 40-character steps.
3. **Emit output**: Output JSON object with `pieceLengths` and `pieceHashes`.

### Acceptance Criteria

- ✅ Generates exact sizes for full and tail pieces.
- ✅ Splits hashes into 40-character slices.
