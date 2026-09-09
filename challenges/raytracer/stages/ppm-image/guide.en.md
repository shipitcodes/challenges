## PPM Image Serialization (P3 Format)

The plaintext **Portable Pixmap (PPM P3)** image format provides human-readable image output without compression dependencies.

### Mental Model: PPM P3 Layout

1. **Header**: Magic `P3`, width, height, max color `255`.
2. **Pixel Matrix**: Scanlines top-to-bottom, pixels left-to-right.
3. **Clamping**: Clamp color floats to $[0.0, 1.0]$ before scaling to $[0, 255]$.

### Your Goal in this Stage

Render valid clamped PPM images for `op: "ppm-image"`.

#### Input Format

```json
{
  "op": "ppm-image",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "ppm-image",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "ppm-image"` and `fixture`.
2. **Frame PPM**: Write P3 header and clamped pixel values.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Conforms to PPM P3 standard.
- ✅ Clamps channel values to 0-255.
