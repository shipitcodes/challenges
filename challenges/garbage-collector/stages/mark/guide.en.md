## Mark Phase (Graph Tracing)

In a Mark-and-Sweep collector, the mark phase traces the object graph starting from roots, flagging all reachable live objects.

### Mental Model: Graph Traversal (BFS / DFS)

1. Start at `roots`.
2. Push roots onto a worklist/queue.
3. While queue has elements:
   - Pop address. If unvisited, mark it live.
   - Traverse outward `refs` and enqueue them.
4. Output sorted marked addresses.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "mark"`, `roots`, and `objects`. Output sorted reachable addresses in `marked`.

#### Input Format

```json
{
  "op": "mark",
  "roots": [0],
  "objects": [
    { "at": 0, "refs": [16] },
    { "at": 16, "refs": [0] },
    { "at": 32, "refs": [] }
  ]
}
```

#### Output Format

```json
{
  "marked": [0, 16]
}
```

### Step-by-Step Implementation Guide

1. **Index objects**: Map `at` to its outgoing `refs`.
2. **Traverse graph**: Use a Set to prevent cyclic loops.
3. **Sort output**: Sort marked addresses numerically ascending.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Discovers all reachable nodes transitively.
- ✅ Handles cyclic references cleanly.
- ✅ Excludes unreachable nodes.
