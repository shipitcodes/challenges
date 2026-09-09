## Ray-Sphere Intersection (Quadratic Solutions)

A sphere with center $\mathbf{C}$ and radius $R$ satisfies $(\mathbf{P} - \mathbf{C}) \cdot (\mathbf{P} - \mathbf{C}) = R^2$. Substituting ray $\mathbf{P}(t)$ yields quadratic $a t^2 + b t + c = 0$.

### Mental Model: Quadratic Roots and Bounding

- Discriminant $\Delta = b^2 - 4ac$.
- If $\Delta < 0$: ray misses.
- If $\Delta \ge 0$: select smallest positive $t$ within $[t_{\min}, t_{\max}]$.

### Your Goal in this Stage

Compute ray-sphere intersection roots for `op: "sphere-hit"`.

#### Input Format

```json
{
  "op": "sphere-hit",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "sphere-hit",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "sphere-hit"` and `fixture`.
2. **Solve quadratic**: Find valid root $t$ inside $[t_{\min}, t_{\max}]$.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Solves ray-sphere intersections accurately.
- ✅ Selects the nearest valid positive root.
