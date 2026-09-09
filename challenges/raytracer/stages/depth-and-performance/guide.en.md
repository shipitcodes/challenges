## Depth of Field and Bounce Limits

Finish the raytracer with camera defocus blur (thin-lens approximation) and recursion depth caps preventing infinite bounce loops.

### Mental Model: Lens Aperture and Recursion Bounds

- Ray origins jitter across lens disk aperture focused on focal plane.
- Bounces terminate when depth limit reaches 0, returning black.

### Your Goal in this Stage

Support lens aperture defocus and bounce capping for `op: "depth-and-performance"`.

#### Input Format

```json
{
  "op": "depth-and-performance",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "depth-and-performance",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "depth-and-performance"` and `fixture`.
2. **Cap recursion**: Decrement bounce counter.
3. **Thin lens aperture**: Jitter ray origin on camera aperture disk.
4. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Limits ray bounce depth.
- ✅ Models thin-lens depth of field.
