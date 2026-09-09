## Dielectric Glass and Shadow Rays

Dielectrics (glass, water) refract light via Snell's Law and reflect at glancing angles via Schlick's approximation, switching to total internal reflection when refraction is geometrically impossible.

### Mental Model: Snell's Law and Schlick Fresnel

- **Snell's Law**: $\eta \sin(\theta) = \eta' \sin(\theta')$.
- **Total Internal Reflection**: Mandatory reflection when $\sin(\theta') > 1.0$.
- **Schlick Approximation**: Models angle-dependent reflectivity.

### Your Goal in this Stage

Support refraction and dielectrics for `op: "glass-shadows"`.

#### Input Format

```json
{
  "op": "glass-shadows",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "glass-shadows",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "glass-shadows"` and `fixture`.
2. **Snell's refraction**: Compute refracted vector or total internal reflection.
3. **Schlick reflectance**: Determine reflection probability.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Simulates glass refraction and total internal reflection.
- ✅ Applies Schlick approximation.
