## Recursive Tree Search and Binary File Detection (-r)

With `grep -r`, grep traverses a file hierarchy, filtering binary assets and formatting matches with `file:line:content`.

### Mental Model: Binary Sniffing and Canonical Formatting

1. **Binary files**: Files containing null bytes (`\0` or `\u0000`) are classified as binary and skipped.
2. **Determinism**: File paths must be visited in **lexicographical order** (`"a.txt"` before `"b.txt"`).
3. **Match format**: Matches follow the standard Unix pattern:
   `"<filename>:<1-based_line_number>:<line_content>"`

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "search-tree"`, `pattern`, and a `tree` map. Output the sorted canonical matches.

#### Input Format

```json
{
  "op": "search-tree",
  "pattern": "TODO",
  "tree": {
    "b.txt": "TODO\n",
    "a.txt": "ok\nTODO\n",
    "bin.dat": "\u0000TODO"
  }
}
```

#### Output Format

```json
{
  "matches": ["a.txt:2:TODO", "b.txt:1:TODO"],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Sort files**: Collect keys of `tree` and sort alphabetically.
2. **Sniff binaries**: Skip any file containing null bytes (`"\0"` or `"\u0000"`).
3. **Scan text files**:
   - Split file into lines with 1-based index.
   - On match, append `filename + ":" + lineNum + ":" + line` to `matches`.
4. **Emit output**: Set `exit: 0` if matches found, else `1`. Print JSON to stdout.

### Acceptance Criteria

- ✅ Skips files with null bytes.
- ✅ Processes files in alphabetical order.
- ✅ Outputs matches formatted as `file:line:content`.
