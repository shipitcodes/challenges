## Which way does the surface face?

Your renderer finds the closest sphere along a ray. Every material from now
on needs one more fact about the hit: the **normal**, the unit vector
perpendicular to the surface. This stage computes normals, decides whether
the ray hit the outside or the inside of a surface, adds infinite **planes**,
and makes the closest-hit rule across many objects explicit.

## Normals and face orientation

- For a sphere, the **outward normal** at hit point $\mathbf{p}$ is
  $(\mathbf{p} - \mathbf{c}) / r$: each component of `p - center` divided by
  the radius. Dividing by $r$, instead of normalizing, gives a unit vector
  directly.
- For a plane, the outward normal is the plane's own unit normal.

The program stores the normal that faces **against the ray**. Compute
`front = dot(d, outward) < 0`. If the ray arrives from the outside, `front`
is true and the normal is `outward`. Otherwise the ray hit the back face
(the inside of a sphere, or the underside of a plane), and the normal is the
negated outward normal. Materials only ever see this face normal, and glass
in stage 8 uses `front` to know whether the ray is entering or leaving.

## Planes

`plane px py pz nx ny nz MATERIAL` is the infinite plane through point
$\mathbf{p}_0$ with normal $\mathbf{n}$. When the line is read, store
$\mathbf{n}$ as `unit(n)`; a zero normal is an error. To intersect:

```text
denom = dot(n, d)
if denom == 0: no hit                 the ray is parallel to the plane
t = dot(n, p0 - origin) / denom
if not (tmin < t < tmax): no hit
```

A negative `t` means the plane is behind the ray. The plane is two-sided:
seen from the side opposite its normal, `front` is false.

## The scene and the closest hit

Spheres and planes share one list, numbered from 0 in declaration order. Test
every object with the current `(tmin, tmax)`. When one is hit, set `tmax` to
its `t`, so later objects must be strictly closer to replace it. Two objects
hit at exactly the same `t` therefore keep the one declared first. The
winner gives the `t`, the point `origin + d × t`, the face normal and the
material. Lights in stage 8 are not objects and do not take indices.

## Commands in this stage

- `plane px py pz nx ny nz MATERIAL` adds a plane.
- New material `normal` (no parameters): colors the surface with its face
  normal, mapped from $[-1, 1]$ to $[0, 1]$:
  `((nx + 1) * 0.5, (ny + 1) * 0.5, (nz + 1) * 0.5)`. It is the classic way to
  check normals visually.
- `surface ox oy oz dx dy dz` prints `k side nx ny nz` for the closest hit,
  where `k` is the object index, `side` is `front` or `back`, and the last
  three numbers are the face normal. It prints `miss` when nothing is hit. A
  zero direction is an error, as in `hit`.
- `hit` and `render` now include planes and use the same closest-hit rule.

### Example

```text
sphere 0 0 -1 0.5 normal
plane 0 -0.5 0 0 1 0 flat 0.5 0.5 0.5
surface 0 0 0 0 0 -1
surface 0 0 -1 1 0 0
hit 0 0 0 0 -1 -1
surface 0 0 0 0 -1 -1
```

prints

```text
0 front 0.000000 0.000000 1.000000
0 back -1.000000 0.000000 0.000000
0.500000 0.000000 -0.500000 -0.500000
1 front 0.000000 1.000000 0.000000
```

The second ray starts at the sphere's center and hits the inside at
`(0.5, 0, -1)`. The outward normal `(1, 0, 0)` points the same way as the
ray, so the face is `back` and the stored normal is `(-1, 0, 0)`. The last
two lines hit the ground plane, object 1.

![Two spheres colored by their normals resting on a flat green plane](assets/normal-spheres.png "Normal-shaded spheres on a plane, 24×16 pixels enlarged 8 times")

## Implementation direction

- Return a small hit record from the scene query: index, `t`, point, face
  normal, `front` and material. The material code of the next stages reads
  it.
- Store the plane normal already normalized so every hit reuses it.
- Keep `hit` working unchanged; `surface` reuses the same search.

## Try it locally

```sh
printf 'image 24 16\ncamera 0 0.4 1 0 0 -1 0 1 0\nviewport 1.4\nplane 0 -0.5 0 0 1 0 flat 0.35 0.45 0.3\nsphere 0 0 -1 0.5 normal\nrender\n' | ./.shipcode/app > normals.ppm
```

The top of the sphere looks green (normal `+y`), the side facing the camera
looks blue (`+z`), and the right side looks pink (`+x`).

## Debugging tips

- `surface` from inside reports `front`: compute `front` from the outward
  normal, before flipping it.
- Normals longer than 1: you forgot to divide by the radius, or the plane
  normal was not normalized when the line was read.
- The far sphere covers the near one: you returned the first hit instead of
  shrinking `tmax`.
- Equal-distance objects pick the second: the replacement test must be
  strict, `t < tmax`.
- A ray parallel to a plane crashes or prints `inf`: check `denom == 0`
  first.

## Acceptance criteria

- `surface` reports the index, `front` and the outward normal on a front
  face.
- A hit from inside reports `back` and the flipped normal.
- Sphere normals are divided by the radius and have unit length.
- The closest object wins even when the far one is declared first.
- Two hits at the same `t` keep the first declared object.
- A ray hits a ground plane at the right `t` and point.
- The plane normal from the input is normalized.
- A ray parallel to a plane, or moving away from it, misses.
- A plane seen from below reports `back`.
- `render` draws a normal-shaded sphere, spheres on a plane, and a near
  sphere hiding a far one.
- A zero plane normal and extra material parameters each produce
  `error: line N`, empty stdout and exit code 1.
