## Antialiasing (Multi-Sample Averaging)

Casting a single ray per pixel produces jagged edges (aliasing). Multi-sampling shoots multiple jittered rays per pixel and averages their colors.

### Mental Model: Sub-Pixel Jitter

- Shoots $N$ rays per pixel with random sub-pixel offsets: $u = (x + \text{rand()}) / W$.
- Averages accumulated colors: $\mathbf{C} = \frac{1}{N} \sum \mathbf{C}_i$.
- Uses deterministic seed for reproducibility.

### Your Goal in this Stage

Implement multi-sample antialiasing for `op: "antialiasing"`.

#### Input Format

```json
{
  "op": "antialiasing",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "antialiasing",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "antialiasing"` and `fixture`.
2. **Multi-sample loop**: Jitter subpixel coordinates and average results.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Averages sub-pixel ray samples cleanly.
