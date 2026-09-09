## The Commit Pipeline (Full commit workflow)

The high-level `git commit` command synchronizes the entire repository pipeline: writes tree snapshot, instantiates commit pointing to current HEAD as parent, and advances the current branch pointer.

### Mental Model: Atomic Commit Pipeline

1. **Write Tree**: Generates root tree from working directory.
2. **Resolve Parent**: Reads current commit from HEAD pointer (if not initial commit).
3. **Instantiate Commit**: Creates commit object linking tree, parent, and metadata.
4. **Advance Ref**: Updates current branch file with new commit SHA-1.

### Your Goal in this Stage

Unify tree writing, commit generation, and ref advance for `op: "commit-command"`.

#### Input Format

```json
{
  "op": "commit-command",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "commit-command",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "commit-command"` and `fixture`.
2. **Write tree**: Compute current root tree hash.
3. **Create commit**: Link root tree and parent commit.
4. **Advance branch**: Update branch pointer with new commit hash.
5. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Orchestrates write-tree, commit creation, and branch update.
- ✅ Handles both root commits and child commits.
