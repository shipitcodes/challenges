## Union Filesystem Layers (OverlayFS and Whiteouts)

Container images are composed of stacked layers. When layering filesystems (like OverlayFS), file deletions in upper layers are marked using **whiteout** files prefixed with `.wh.<filename>`.

### Mental Model: Layer Merging and Whiteouts

Layers apply sequentially from base to top:

1. Each layer maps file paths to contents: `{ "a": "1", "x": "old" }`.
2. Upper layers overwrite existing files or add new ones.
3. A key starting with `".wh."` (e.g. `".wh.x"`):
   - Deletes target file `"x"` from the merged view.
   - The whiteout marker itself is never exposed in the merged view.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "merge-layers"` and `layers`. Return the merged state in `files`.

#### Input Format

```json
{
  "op": "merge-layers",
  "layers": [
    { "a": "1", "x": "old" },
    { ".wh.x": "", "b": "2" }
  ]
}
```

#### Output Format

```json
{
  "files": {
    "a": "1",
    "b": "2"
  }
}
```

### Step-by-Step Implementation Guide

1. **Initialize merged map**: `files = {}`.
2. **Process layers**:
   - If key starts with `".wh."`: delete `files[key.slice(4)]`.
   - Else: assign `files[key] = value`.
3. **Emit output**: Print JSON with `files`.

### Acceptance Criteria

- ✅ Merges layers in ascending order.
- ✅ Correctly deletes files targeted by `.wh.*` whiteout markers.
