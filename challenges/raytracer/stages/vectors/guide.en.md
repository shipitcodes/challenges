## 3D Vector Math and Linear Colors

Raytracers simulate physics of light using 3D Cartesian geometry. In this stage, build a foundational 3D vector primitive and linear RGB color representations.

### Mental Model: Core Vec3 Operations

A vector $\mathbf{v} = (x, y, z)$ expresses positions, directions, and color channels:

- Vector arithmetic: addition, subtraction, scalar multiplication.
- **Dot product**: $\mathbf{u} \cdot \mathbf{v} = u_x v_x + u_y v_y + u_z v_z$.
- **Cross product**: $\mathbf{u} \times \mathbf{v}$ yields orthogonal normal.
- **Magnitude and Unit Normalization**: $\hat{\mathbf{v}} = \mathbf{v} / \|\mathbf{v}\|$.

### Your Goal in this Stage

Implement 3D vector primitives for `op: "vectors"`.

#### Input Format

```json
{
  "op": "vectors",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "vectors",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "vectors"` and `fixture`.
2. **Vector struct**: Implement arithmetic, dot product, cross product, and normalization.
3. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Accurate vector operations and unit normalization.
- ✅ Rejects invalid input with exit code 1.
