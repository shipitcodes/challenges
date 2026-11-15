## Light that bounces

Until now a hit simply returned a color. Real surfaces return light that
arrives from elsewhere: a matte wall scatters it in all directions, a mirror
sends it on in one direction. This stage turns `trace` into a small **path
tracer**. At each hit the material picks a new direction, `trace` follows the
bounced ray, and the surface color filters what comes back. The sky is the
light source, and the samples from stage 6 average the noise away.

## The recursive trace

`trace(origin, d, depth, stream)` now has a bounce budget:

```mermaid
---
title: One call of trace
---
flowchart TD
  A{"depth ≤ 0?"} -->|yes| B["return black"]
  A -->|no| C{"closest hit in (0.001, ∞)?"}
  C -->|no| D["return sky(d)"]
  C -->|yes| E{"material"}
  E -->|flat or normal| F["return its color"]
  E -->|diffuse or metal| G["pick a bounce direction"]
  G --> H["trace(hit point, new direction, depth − 1)"]
  H --> I["return albedo × returned color"]
```

`render` calls `trace` with the current `depth` (default 10), so a path can
have at most `depth` segments; when the budget runs out the path returns
black. The bounced ray starts at the hit point and uses the face normal from
stage 5. "albedo × color" is your `mul`: component by component.

**Diffuse** (`diffuse r g b`): a
[Lambertian](https://en.wikipedia.org/wiki/Lambertian_reflectance "An ideal matte surface whose brightness does not depend on the viewing angle")
surface. Adding a random unit vector to the normal gives directions spread
around the normal, more of them near it, which is exactly the cosine
falloff of a matte surface.

```text
dir = normal + random_unit_vector()
if |dir.x| < 1e-8 and |dir.y| < 1e-8 and |dir.z| < 1e-8: dir = normal
return albedo × trace(p, dir, depth - 1)
```

**Metal** (`metal r g b fuzz`): a mirror. The perfect reflection of `v`
about the unit normal `n` is

$$
\text{reflect}(\mathbf{v}, \mathbf{n}) = \mathbf{v} - \mathbf{n}\,(2\,(\mathbf{v} \cdot \mathbf{n}))
$$

computed as `v - n × (2 * dot(v, n))`. `fuzz` blurs it:

```text
dir = unit(reflect(d, normal))
if fuzz > 0: dir = dir + random_unit_vector() × fuzz
if dot(dir, normal) <= 0: return black       the ray went into the surface
return albedo × trace(p, dir, depth - 1)
```

With `fuzz` 0 no random number is drawn, so a perfect mirror is
deterministic.

**Random unit vector.** Use rejection sampling, drawing from the pixel's
stream:

```text
loop:
    x = -1 + 2 * random()        in this order: x, y, z
    y = -1 + 2 * random()
    z = -1 + 2 * random()
    lensq = dot((x, y, z), (x, y, z))
    if 0 < lensq <= 1: return unit((x, y, z))
```

Points outside the unit sphere are discarded and three new numbers drawn.

**When numbers are drawn.** A diffuse or fuzzy metal hit draws its numbers
**before** calling `trace` for the bounce, even when that call will return
black at once because `depth - 1` is 0. Within a pixel, the bounces of one
sample come after that sample's offsets and before the next sample (see the
order diagram in stage 6).

## Commands in this stage

- `depth D` sets the bounce budget, an integer from 1 to 1000 (default 10).
- `diffuse r g b` and `metal r g b fuzz` are new materials for `sphere` and
  `plane`. Colors must be 0 or greater, and `fuzz` must be between 0 and 1.
- `reflect vx vy vz nx ny nz` prints `reflect(v, n)` as given, without
  normalizing either vector.
- `flat` and `normal` keep returning their color without bouncing, so every
  earlier image is unchanged.

### Example

```text
reflect 1 -1 0 0 1 0
image 3 1
viewport 1
depth 1
sphere 0 0 -1 0.4 diffuse 0.5 0.5 0.5
sphere 1 0 -1 0.4 flat 0.2 0.5 0.9
render
```

prints

```text
1.000000 1.000000 0.000000
P3
3 1
255
221 236 255
0 0 0
114 181 242
```

With `depth 1` the diffuse sphere has no budget left for its bounce, so it
is black. The flat sphere does not bounce and keeps its color.

![Three spheres on yellow ground: a mirror on the left, a blue diffuse sphere in the middle and a fuzzy gold metal on the right](assets/materials.png "Diffuse, mirror and fuzzy metal, 32×24 pixels with 8 samples")

The depth limit is easy to see between two facing mirrors: every extra bounce
reveals another reflection of the floor and the orange sphere.

![The same corridor of two facing mirrors rendered with depth 2 and depth 6](assets/mirror-depth.png "Facing mirrors: depth 2 on the left, depth 6 on the right")

## Implementation direction

- Pass the stream and the remaining depth through `trace`; recursion is the
  most direct translation. If you prefer a loop, keep the same draws in the
  same order. Multiplying the albedos left to right instead of right to left
  changes only the last bits, and the tests leave a margin for that.
- Keep the stage 8 extension in mind: a diffuse hit will return
  `albedo × (direct + incoming)`, where `direct` is `(0, 0, 0)` without
  lights, so writing `albedo × (zero + incoming)` now changes nothing.
- Count paths, not pixels, when you profile; the inner loop is now the scene
  query inside `trace`.

## Try it locally

```sh
printf 'image 32 24\ncamera 0 0.3 1.6 0 0 -1 0 1 0\nviewport 1.1\nsamples 16\nplane 0 -0.5 0 0 1 0 diffuse 0.8 0.8 0.05\nsphere 0 0 -1 0.5 diffuse 0.1 0.2 0.5\nsphere -1.05 0 -1 0.5 metal 0.8 0.8 0.8 0\nrender\n' | ./.shipcode/app > materials.ppm
```

Try 400×300 with 64 samples for a detailed image; it takes longer but uses
the same scene.

## Debugging tips

- Images are much darker or lighter everywhere: check that you multiply by
  the albedo and return black only when `depth ≤ 0`.
- Black speckles on diffuse surfaces ("shadow acne"): the bounced ray hit its
  own surface; the scene query must use `tmin = 0.001`.
- A perfect mirror does not match: reflect the **unnormalized** ray direction
  and then normalize, and do not draw a random vector when `fuzz` is 0.
- Everything matches with `samples 1` and `depth 1` but not with more
  bounces: the order of random draws differs. Check x, y, z order and that you
  reject points with `lensq > 1` (not `≥ 1`) or `lensq = 0`.
- Mirror corridors stay black: absorbed rays (`dot ≤ 0`) return black, but a
  valid reflection must continue with `depth - 1`.

## Acceptance criteria

- `reflect` mirrors vectors about a normal.
- With `depth 1`, diffuse surfaces are black while flat surfaces keep their
  color.
- A diffuse sphere on diffuse ground renders with path-traced bounces.
- Bounced light is tinted by the albedo of each surface.
- A perfect mirror (fuzz 0) reflects the scene.
- Fuzz blurs the reflection.
- Facing mirrors stop at the depth limit (depth 2 and depth 6).
- Diffuse, mirror and fuzzy metal spheres render together.
- Fuzz above 1, depth 0 and a negative diffuse color each produce
  `error: line N`, empty stdout and exit code 1.
