## Final File Assembly

Once all pieces are downloaded and validated, the client concatenates them in numerical order to reconstruct the target file.

### Mental Model: In-Order Piece Splicing

Pieces may arrive out of order:

- `[[2, "6768"], [0, "616263"], [1, "646566"]]`
  Sort pieces by index (`0, 1, 2`) and concatenate their hex strings to produce the full file.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "assemble-file"`, `length`, `pieceLength`, and `pieces`. Reconstruct the full `hex` file payload.

#### Input Format

```json
{
  "op": "assemble-file",
  "length": 8,
  "pieceLength": 3,
  "pieces": [
    [2, "6768"],
    [0, "616263"],
    [1, "646566"]
  ]
}
```

#### Output Format

```json
{
  "hex": "6162636465666768",
  "completed": 3,
  "total": 3
}
```

### Step-by-Step Implementation Guide

1. **Calculate total pieces**: `total = Math.ceil(length / pieceLength)`.
2. **Sort pieces**: Sort by index (`p[0]`).
3. **Concatenate**: Join hex slices.
4. **Emit output**: Print JSON object with `hex`, `completed`, and `total`.

### Acceptance Criteria

- ✅ Restores in-order sequence from arbitrary arrival orders.
- ✅ Produces exact concatenated file hex.
