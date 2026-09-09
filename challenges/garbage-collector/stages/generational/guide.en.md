## Generational Garbage Collection

Most objects die young. Generational collectors partition memory into **Young** and **Old** generations, collecting the young generation frequently (_Minor GC_).

### Mental Model: Minor GC and Object Aging

- **Minor GC**: Collects only young generation objects.
- **Tenuring / Promotion**: Surviving objects increment their `age`. Those surpassing the threshold (age $ge 2$) are promoted into the old generation.
- **Remembered Set**: Pointers from old to young generation (`oldRefs`) act as roots during minor GCs.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "minor-gc"`, `young: [[id, age], ...]`, `oldRefs: [[oldId, youngId], ...]`, and `roots`. Determine `promoted`, `collected`, and `remembered` IDs.

#### Input Format

```json
{
  "op": "minor-gc",
  "young": [
    [1, 1],
    [2, 3]
  ],
  "oldRefs": [[10, 2]],
  "roots": [1]
}
```

#### Output Format

```json
{
  "promoted": [2],
  "collected": [1],
  "remembered": [10]
}
```

### Step-by-Step Implementation Guide

1. **Promote mature objects**: Identify young objects with age $ge 2$.
2. **Collect remaining unpromoted objects**: Track collected IDs.
3. **Capture remembered set**: Collect old generation IDs holding references.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Promotes mature objects.
- ✅ Preserves inter-generational pointers in remembered set.
