## Multi-file Search and Match Count (-c)

In production usage, `grep` often searches across multiple files simultaneously. The `-c` flag prints the count of matching lines per file instead of the line text.

### Mental Model: Per-File Counts

When `"c"` flag is supplied alongside `files: [[name1, content1], ...]`:

- Count matching lines in each file independently.
- Output contains `counts: [[name, count], ...]` matching the file order.
- Exit status is `0` if **at least one file** has $>0$ matches; if all counts are 0, `exit` is `1`.

### Your Goal in this Stage

Support multi-file search with the `"c"` counting flag.

#### Input Format

```json
{
  "op": "search",
  "pattern": "a",
  "flags": ["c"],
  "files": [
    ["uno.txt", "a\nb\na\n"],
    ["dos.txt", "b\n"]
  ]
}
```

#### Output Format

```json
{
  "counts": [
    ["uno.txt", 2],
    ["dos.txt", 0]
  ],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Detect multi-file mode**: Inspect `files` and check for `"c"` in `flags`.
2. **Process each file**:
   - Split file content into lines.
   - Count matching lines (honoring other flags like `"i"` or `"v"`).
   - Append `[filename, count]` to `counts`.
3. **Set overall exit status**: `0` if any count $> 0$, else `1`.
4. **Emit output**: Print JSON to stdout.

### Acceptance Criteria

- ✅ Emits accurate match counts per file.
- ✅ Preserves input file order.
- ✅ Sets `exit: 0` when matches exist across the fileset, `1` when all are zero.
