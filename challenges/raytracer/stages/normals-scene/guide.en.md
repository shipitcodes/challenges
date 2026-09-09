## Surface Normals and Scene Aggregation

Surface normals determine lighting orientation. A scene contains multiple objects and resolves the closest hit along each ray.

### Mental Model: Sphere Normal and Closest Hit

1. Normal at hit point $\mathbf{P}$: $\mathbf{N} = (\mathbf{P} - \mathbf{C}) / R$.
2. Scene traversal updates $t_{\max}$ to the closest hit found so far, implementing natural depth occlusion.

### Your Goal in this Stage

Calculate unit normals and aggregate scene intersections for `op: "normals-scene"`.

#### Input Format

```json
{
  "op": "normals-scene",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "normals-scene",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "normals-scene"` and `fixture`.
2. **Compute unit normal**: $\mathbf{N} = (\mathbf{P} - \mathbf{C}) / R$.
3. **Scene traversal**: Update $t_{\max}$ upon each hit to resolve nearest object.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Computes outward surface normals.
- ✅ Correctly occludes farther scene objects.
