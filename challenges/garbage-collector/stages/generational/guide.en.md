## Generational collection: reachability before age

Reuse root traversal and marking. A minor collection may reclaim only unreachable young objects.

### Contract

Read one JSON document with `op: "minor-gc"`, `young: [[id, age], ...]`, `roots: [id, ...]`, and `oldRefs: [[oldId, youngId], ...]`. Young IDs are unique integers and ages are nonnegative integers. This stage has no young-to-young edges: a young object is reachable when named in `roots` or targeted by `oldRefs`.

Input age counts previously survived cycles. Increment each survivor's age once and promote it when the new age is at least 2. Reachable objects below the promotion threshold stay in the nursery, not in `collected`. Age cannot make an unreachable object live.

Return `promoted` and `collected` in `young` order. `remembered` contains the source IDs from `oldRefs`, deduplicated in first-occurrence order. It describes the remembered set examined during this cycle, before removing references following promotion.

### Example

```json
{
  "op": "minor-gc",
  "young": [
    [1, 1],
    [2, 3],
    [3, 0]
  ],
  "oldRefs": [[10, 2]],
  "roots": [1]
}
```

```json
{ "promoted": [1, 2], "collected": [3], "remembered": [10] }
```

### Implementation direction

Reuse the reachable/unreachable distinction from marking. Classify objects before updating survivor ages. Check an age-zero root, an old but unreachable young object, and multiple references from the same old object.

### Errors and acceptance

Reject missing fields, wrong types, duplicate young IDs, and negative ages with empty stdout, a diagnostic containing `error` on stderr, and exit 1. Valid input exits 0 with compact JSON and a final newline. A root must never appear in `collected`.
