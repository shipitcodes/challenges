## B-Tree Page Headers and Cell Pointers

SQLite structures data into B-tree pages of four types: `0x0d` (table leaf), `0x05` (table interior), `0x0a` (index leaf), and `0x02` (index interior).

### Mental Model: Page Header and Pointers

1. **Header**:
   - Byte 0: Page type flag.
   - Bytes 3..4: Cell count ($N$).
   - Bytes 5..6: Content area start offset.
   - Bytes 8..11 (interior only): Right-most child page pointer.
2. **Cell Pointer Array**: $N$ 2-byte big-endian offsets to cell records.

### Your Goal in this Stage

Parse page headers and cell offsets for `op: "btree-pages"`.

#### Input Format

```json
{
  "op": "btree-pages",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "btree-pages",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "btree-pages"` and `fixture`.
2. **Parse header and pointers**: Read type, cell count, and 16-bit cell offsets.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Identifies B-tree page types.
- ✅ Extracts cell pointer offsets accurately.
