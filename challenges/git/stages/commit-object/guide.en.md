## Create Commit Objects (commit-tree)

A Git **commit** is an immutable text object binding a root tree snapshot, parent commit hashes, author/committer provenance, and an explanatory message.

### Mental Model: Commit Text Serialization

```text
commit <byte_count>\0tree <root_tree_sha>
parent <parent_sha>
author User <user@example.com> 1700000000 +0000
committer User <user@example.com> 1700000000 +0000

Commit message body
```

- Initial root commits omit `parent`.
- Metadata separates from commit message via a blank newline.
- Framed with `commit <size>\0`, zlib-deflated, and stored under `.git/objects/`.

### Your Goal in this Stage

Construct and store commit objects for `op: "commit-object"`.

#### Input Format

```json
{
  "op": "commit-object",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "commit-object",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "commit-object"` and `fixture`.
2. **Assemble commit payload**:
   - Write `tree`, optional `parent`, `author`, and `committer` lines.
   - Insert blank delimiter line `\n`.
   - Append message body.
3. **Frame and compress**: Prefix with `commit <len>\0`, deflate, and save.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Formats commit metadata accurately.
- ✅ Separates message with blank line.
- ✅ Deflates and stores commit in object store.
