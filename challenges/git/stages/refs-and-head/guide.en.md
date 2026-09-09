## Reference Management and HEAD (Refs & Symbolic Pointers)

Branches in Git are simple text files called **references** storing a 40-character commit hash. The **HEAD** file indicates the current working context.

### Mental Model: Symbolic References vs Detached HEAD

1. **Symbolic HEAD**:
   - Contains `ref: refs/heads/main\n`.
   - Resolves target commit by reading `.git/refs/heads/main`.
2. **Detached HEAD**:
   - Contains direct 40-character SHA-1 commit hash.
3. **Branch Updates**:
   - Writes 40-character hash followed by newline into `.git/refs/heads/<branch>`.

### Your Goal in this Stage

Implement reference resolution and pointer updating for `op: "refs-and-head"`.

#### Input Format

```json
{
  "op": "refs-and-head",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "refs-and-head",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "refs-and-head"` and `fixture`.
2. **Resolve HEAD**: Follow `ref: ` targets to current commit hash.
3. **Mutate branch ref**: Write updated commit hash to `.git/refs/heads/`.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Resolves symbolic HEAD references recursively.
- ✅ Updates branch heads cleanly.
