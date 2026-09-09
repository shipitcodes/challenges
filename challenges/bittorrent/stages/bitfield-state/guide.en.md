## Piece Availability: Bitfield Parsing

BitTorrent peers share piece availability via a **bitfield** message where each bit flags a piece (1 = available, 0 = missing).

### Mental Model: Bit Ordering (MSB First)

High bits represent lower piece indices:

- Byte 0: Bit 7 -> Piece 0, Bit 6 -> Piece 1, ..., Bit 0 -> Piece 7.
- Byte 1: Bit 7 -> Piece 8, etc.
- Any padding bits exceeding `pieceCount` in the final byte are ignored.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "bitfield"`, `pieceCount`, and bitfield `hex`. Return the sorted list of available piece indices.

#### Input Format

```json
{
  "op": "bitfield",
  "pieceCount": 10,
  "hex": "a040"
}
```

#### Output Format

```json
{
  "pieces": [0, 2, 9]
}
```

### Step-by-Step Implementation Guide

1. **Iterate bytes**: Inspect bits from MSB (7) down to LSB (0).
2. **Map index**: `pieceIndex = byteIdx * 8 + (7 - bit)`.
3. **Filter**: If bit is 1 and `pieceIndex < pieceCount`, record index.
4. **Emit output**: Print JSON with `pieces`.

### Acceptance Criteria

- ✅ Accurately decodes bitfield indices.
- ✅ Truncates padding bits past `pieceCount`.
