## Diffuse and Metal Materials

Materials govern ray interactions: absorbing light, scattering randomly (diffuse), or bouncing mirror-like (specular reflection).

### Mental Model: Scattering and Reflection

1. **Lambertian Diffuse**: Scatters in random hemisphere direction $\mathbf{N} + \mathbf{randomUnitVector}$. Attenuates by albedo.
2. **Metal**: Reflects across normal: $\mathbf{r} = \mathbf{v} - 2(\mathbf{v} \cdot \mathbf{N})\mathbf{N}$, with optional fuzz roughness.

### Your Goal in this Stage

Implement diffuse scattering and specular reflection for `op: "diffuse-metal"`.

#### Input Format

```json
{
  "op": "diffuse-metal",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "diffuse-metal",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "diffuse-metal"` and `fixture`.
2. **Lambertian**: Implement diffuse hemisphere scatter.
3. **Metal**: Implement ray reflection with fuzz parameter.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Simulates diffuse scattering and metal reflection.
