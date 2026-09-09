## Capture Groups

Parentheses also **capture** matching substrings for extraction.

### Mental Model: Indexed Capture Vectors

Groups index by the position of their opening parenthesis:

- `(a+)(b)` over `"zaaab"`:
  - Total span: `[1, 5]` (`"aaab"`).
  - Group 1: `"aaa"`.
  - Group 2: `"b"`.
  - `groups: ["aaa", "b"]`.

### Your Goal in this Stage

Record substrings matched by each parenthesized group in `groups`.

#### Input Format

```json
{
  "op": "search",
  "pattern": "(a+)(b)",
  "text": "zaaab"
}
```

#### Output Format

```json
{
  "matched": true,
  "span": [1, 5],
  "groups": ["aaa", "b"]
}
```

### Step-by-Step Implementation Guide

1. **Record group bounds**: Store start/end indices upon entering and leaving parens.
2. **Extract slices**: Slice captured substrings.
3. **Emit output**: Print JSON with `groups`.

### Acceptance Criteria

- ✅ Captures text within parentheses.
- ✅ Orders captures by opening parenthesis.
