## Restore the Worktree (restore-worktree)

The restore capability reconciles the working tree to exactly mirror the HEAD tree snapshot: reverting modified files and pruning untracked or orphaned artifacts.

### Mental Model: Worktree Reconciliation

1. Read current HEAD tree file map.
2. Overwrite modified files with original blob bytes and permissions.
3. Delete untracked files absent from the tree.
4. Working tree returns to a clean state.

### Your Goal in this Stage

Reconcile filesystem files to HEAD tree snapshot for `op: "restore-worktree"`.

#### Input Format

```json
{
  "op": "restore-worktree",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "restore-worktree",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "restore-worktree"` and `fixture`.
2. **Load HEAD tree**: Build map of expected paths and hashes.
3. **Reconcile**: Revert modified files, delete untracked files.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Reverts modified files to blob content.
- ✅ Removes orphaned files outside tree.
- ✅ Yields a clean worktree matching HEAD.
