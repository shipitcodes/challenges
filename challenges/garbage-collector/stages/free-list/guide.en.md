## Free List Coalescing

When adjacent objects die, they leave consecutive free blocks. Without coalescing, memory fragments into tiny unusable slices.

### Mental Model: Merging Contiguous Intervals

Two blocks `[start1, size1]` and `[start2, size2]` are adjacent if:
`start1 + size1 === start2`
They coalesce into `[start1, size1 + size2]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "coalesce"` and `free` blocks. Return coalesced `free` blocks.

#### Input Format

```json
{
  "op": "coalesce",
  "free": [
    [0, 8],
    [8, 16],
    [32, 8]
  ]
}
```

#### Output Format

```json
{
  "free": [
    [0, 24],
    [32, 8]
  ]
}
```

### Step-by-Step Implementation Guide

1. **Sort blocks**: By starting offset ascending.
2. **Merge adjacent spans**: If previous block's end equals current block's start, extend previous block length.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Merges contiguous free spaces.
- ✅ Retains separated spans.
