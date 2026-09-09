## Write the Working Tree (Recursive write-tree)

The `write-tree` plumbing command traverses the current working tree (ignoring `.git/`) and generates a bottom-up hierarchy of Git objects: blobs for leaf files and recursive trees for folders.

### Mental Model: Bottom-Up Tree Generation

1. Leaf files become `blob` objects with SHA-1 IDs.
2. Subdirectories become `tree` objects containing their child blob and subtree references.
3. Traversal completes at root producing a single root tree SHA-1 representing project state.

### Your Goal in this Stage

Implement recursive working tree serialization for `op: "write-tree"`.

#### Input Format

```json
{
  "op": "write-tree",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "write-tree",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "write-tree"` and `fixture`.
2. **Recursive descent**:
   - Ignore `.git/`.
   - Write file blobs (`100644` or `100755`).
   - Recurse into directories, write subtree (`40000`).
3. **Persist objects**: Store all objects in `.git/objects/`.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Excludes `.git/` directory from tree objects.
- ✅ Creates subtrees recursively.
- ✅ Persists generated objects into repository.
