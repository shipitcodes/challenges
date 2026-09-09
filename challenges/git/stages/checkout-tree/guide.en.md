## Safe Tree Checkout (checkout-tree)

Switching commits via `checkout` materializes the target commit's root tree onto the working directory. It must be **safe**: aborting cleanly rather than overwriting unstaged local modifications.

### Mental Model: Tree Materialization and Collision Safety

1. Inspect target commit and load its root tree.
2. Collision check: ensure local uncommitted work is not overwritten.
3. Materialize: extract blobs into filesystem files with matching modes (`100644` or `100755`).
4. Update HEAD pointer.

### Your Goal in this Stage

Implement safe working tree checkout for `op: "checkout-tree"`.

#### Input Format

```json
{
  "op": "checkout-tree",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "checkout-tree",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "checkout-tree"` and `fixture`.
2. **Resolve target tree**: Extract hierarchy from commit.
3. **Validate safety**: Abort if collision with uncommitted changes.
4. **Write worktree**: Unpack blobs and preserve file modes.
5. **Update HEAD**: Set active pointer.
6. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Materializes working tree files matching tree records.
- ✅ Preserves executable file permissions.
- ✅ Prevents destructive overwrite of unsaved changes.
