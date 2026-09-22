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

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
