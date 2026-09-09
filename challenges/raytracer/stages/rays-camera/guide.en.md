## Ray and Virtual Camera Model

A ray is a parametric 3D line: $\mathbf{P}(t) = \mathbf{origin} + t \cdot \mathbf{direction}$. The camera projects image pixels into 3D world rays through a virtual viewport.

### Mental Model: Screen-to-World Projection

1. Camera eye at origin.
2. Viewport rectangle positioned at focal length.
3. Maps pixel coordinates $(u, v)$ to world ray direction vectors.

### Your Goal in this Stage

Cast primary camera rays for `op: "rays-camera"`.

#### Input Format

```json
{
  "op": "rays-camera",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "rays-camera",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "rays-camera"` and `fixture`.
2. **Implement Ray**: Position and direction functions.
3. **Camera projection**: Convert pixel offsets to world ray directions.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Evaluates ray equations $\mathbf{P}(t)$.
- ✅ Projects screen coordinates through viewport.
