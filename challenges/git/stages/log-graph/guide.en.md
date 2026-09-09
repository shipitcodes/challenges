## History Traversal (log-graph DAG Walking)

Git history forms a Directed Acyclic Graph (DAG) linked backward via parent pointers. The log command walks this chain from HEAD to root.

### Mental Model: Ancestry Chain Traversal

1. Resolve starting commit from HEAD.
2. For each commit:
   - Decompress and parse commit object.
   - Extract commit hash, author, date, and message.
   - Read `parent` hash pointer.
3. Recurse or loop along `parent` pointers until reaching a root commit lacking parents.

### Your Goal in this Stage

Traverse commit ancestry for `op: "log-graph"`.

#### Input Format

```json
{
  "op": "log-graph",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "log-graph",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "log-graph"` and `fixture`.
2. **Locate tip**: Resolve current HEAD commit hash.
3. **Walk ancestry**: Parse commit objects and follow `parent` hashes.
4. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Traverses commit parents sequentially.
- ✅ Terminates cleanly upon root commit.
