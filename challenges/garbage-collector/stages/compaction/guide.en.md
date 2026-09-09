## Memory Compaction (Sliding Compactor)

Even with coalescing, memory can suffer external fragmentation. **Compaction** slides all live objects towards the beginning of the heap into a single contiguous block, creating a clean continuous free space.

### Mental Model: Sliding and Pointer Forwarding

1. **Sliding**: Objects slide consecutively starting at address 0.
2. **Pointer Forwarding**: All references (`refs`) must update to target new forwarded addresses.
3. **Moved Bytes**: Sum of sizes of objects whose addresses changed.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "compact"` and live `objects`. Output compacted objects with forwarded references and `movedBytes`.

#### Input Format

```json
{
  "op": "compact",
  "objects": [
    { "at": 0, "size": 8, "refs": [24] },
    { "at": 24, "size": 8, "refs": [] }
  ]
}
```

#### Output Format

```json
{
  "objects": [
    { "at": 0, "size": 8, "refs": [8] },
    { "at": 8, "size": 8, "refs": [] }
  ],
  "movedBytes": 8
}
```

### Step-by-Step Implementation Guide

1. **Compute forwarding map**: Assign compact sequential addresses starting at 0. Accumulate `movedBytes` when an object changes position.
2. **Rewrite pointers**: Remap `refs` according to the forwarding table.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Eliminates external fragmentation.
- ✅ Forwards all pointer references cleanly.
- ✅ Tracks moved bytes accurately.
