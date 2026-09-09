## Literal Characters and Dot Metacharacter (.)

A regular expression engine tests whether text satisfies a symbolic pattern. In this first stage, implement prefix matching for literal characters and the dot (`.`) wildcard matching any single character.

### Mental Model: Parallel Pointers

For anchored prefix matching (`op: "match"`):

- Advance pointers across pattern and text simultaneously.
- Dot (`.`) matches any character.
- Literal characters must match verbatim.
- If pattern reaches its end successfully, emit matched interval `span: [0, length]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "match"`, `pattern`, and `text`. Return match status and `span`.

#### Input Format

```json
{
  "op": "match",
  "pattern": "c.t",
  "text": "cat"
}
```

#### Output Format

```json
{
  "matched": true,
  "span": [0, 3]
}
```

### Step-by-Step Implementation Guide

1. **Scan loop**: Compare each pattern character against text.
2. **Handle dot**: Permit any character.
3. **Emit output**: Print JSON with `matched` boolean and `span` array.

### Acceptance Criteria

- ✅ Matches literal strings.
- ✅ Evaluates dot as single-character wildcard.
- ✅ Emits `span: [0, N]`.
