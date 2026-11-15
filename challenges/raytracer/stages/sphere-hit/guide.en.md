## The first object

Your camera already casts one ray per pixel and every ray sees the sky. Now
the scene gets its first object: a **sphere**. Finding where a ray meets a
sphere means solving a quadratic equation, and picking the right root is
where most bugs hide. You also add a `hit` query so you can check the numbers
before looking at pictures.

## The math

A point $\mathbf{p}$ lies on a sphere with center $\mathbf{c}$ and radius $r$
when $(\mathbf{p} - \mathbf{c}) \cdot (\mathbf{p} - \mathbf{c}) = r^2$.
Substitute the ray $\mathbf{p}(t) = \mathbf{o} + t\,\mathbf{d}$ and write
$\mathbf{oc} = \mathbf{c} - \mathbf{o}$:

$$
(\mathbf{d} \cdot \mathbf{d})\,t^2 - 2\,(\mathbf{d} \cdot \mathbf{oc})\,t + (\mathbf{oc} \cdot \mathbf{oc} - r^2) = 0
$$

With $a = \mathbf{d} \cdot \mathbf{d}$, $h = \mathbf{d} \cdot \mathbf{oc}$ and
$c = \mathbf{oc} \cdot \mathbf{oc} - r^2$, the
[quadratic formula](https://en.wikipedia.org/wiki/Quadratic_formula "Solves at² + bt + c = 0; the sign of the discriminant tells how many real roots exist")
simplifies to

$$
t = \frac{h \pm \sqrt{h^2 - a\,c}}{a}
$$

A negative discriminant means the ray misses. Zero means it grazes the
sphere (a tangent ray still counts as a hit). Positive means it enters and
leaves.

## Exact procedure

For one sphere and an interval of valid `t` values `(tmin, tmax)`:

```text
oc   = center - origin
a    = dot(d, d)
h    = dot(d, oc)
c    = dot(oc, oc) - radius * radius
disc = h * h - a * c
if disc < 0: no hit
s    = sqrt(disc)
t    = (h - s) / a                      the nearer root
if not (tmin < t < tmax):
    t = (h + s) / a                     the farther root
    if not (tmin < t < tmax): no hit
```

Both comparisons are **strict**. Every ray in this project uses
`tmin = 0.001` and `tmax = +∞`. The small `tmin` matters later: a ray that
starts on a surface must not hit that same surface at `t ≈ 0`. When the ray
starts inside the sphere, the nearer root is behind it and the farther root
is the answer. When the sphere is behind the ray, both roots are rejected.

The hit point is `origin + d × t`, computed component by component as
`ox + dx * t`. Because `d` is not normalized, `t` is in units of `d`:
doubling `d` halves `t` and gives the same point.

**Several objects.** The scene is a list of objects in declaration order.
To find the closest hit, test the objects in order; every time one is hit,
set `tmax` to its `t` before testing the next. Stage 5 tests this in depth.
Implement it now because your render loop needs it.

## Commands in this stage

- `sphere cx cy cz r MATERIAL` adds a sphere. The radius must be greater than
  0, and a material is required.
- A **material** is a name followed by its parameters, with exactly the
  right count. This stage has one: `flat r g b`, an unlit color returned as
  is (all three values 0 or greater). Later stages add more materials. A name
  that is never part of the language, such as `plasma`, is an error, and so
  is a missing material.
- `hit ox oy oz dx dy dz` casts one ray into the scene and prints
  `t px py pz` for the closest hit, or `miss`. A zero direction is an error.
- `render` now colors each pixel with the material of the closest hit, or the
  sky when the ray hits nothing.

### Example

```text
sphere 0 0 -1 0.5 flat 0.9 0.2 0.1
hit 0 0 0 0 0 -1
hit 0 0 0 0 1 0
hit 0 0 -1 0 0 -1
image 3 3
viewport 1
render
```

prints

```text
0.500000 0.000000 0.000000 -0.500000
miss
0.500000 0.000000 0.000000 -1.500000
P3
3 3
255
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
```

The first ray enters the front of the sphere at `t = 0.5`. The second points
up and misses. The third starts at the center, so the near root is negative
and the far root `t = 0.5` is used. With `viewport 1` all nine pixel centers
of the 3×3 image fall on the sphere.

![Two flat-colored spheres, blue and yellow, over the default sky](assets/flat-spheres.png "Two flat spheres from the tests, 20×10 pixels enlarged 8 times")

## Implementation direction

- Represent an object as its shape data plus its material. A tagged union, an
  enum, or an interface with one implementation per shape all work. Planes
  join in the next stage.
- Write `hit_sphere(sphere, origin, dir, tmin, tmax)` returning either "no
  hit" or `t`. Compute the hit point only once, for the winner.
- Parse the material with a function that the next stages extend.

## Try it locally

```sh
printf 'sphere 0 0 -1 0.5 flat 0.9 0.2 0.1\nhit 0 0 -0.5 0 0 1\nhit 0 0 -0.5 0 0 -1\n' | ./.shipcode/app
```

A ray starting on the surface and pointing outward misses (its roots are
`t = −1` and `t = 0`), while the same ray pointing inward hits the far side at `t = 1`.

## Debugging tips

- Hits appear behind the camera: you accepted negative `t`; check
  `tmin < t`.
- The inside test reports the near root: after rejecting the nearer root you
  must try the farther one.
- A tangent ray misses: only `disc < 0` is a miss; `disc = 0` is a hit.
- `t` is off by a factor of 2: you mixed the simplified formula with $h$ and
  the textbook one with $b = -2h$.
- The surface-start test hits at `t = 0`: the comparison must be strict
  (`0.001 < t`).

## Acceptance criteria

- A ray hitting a sphere in front reports the nearest root and its point.
- A negative discriminant prints `miss`.
- A ray starting inside the sphere uses the far root.
- A sphere behind the ray is ignored.
- `t` scales with the length of the direction while the point stays the
  same.
- A tangent ray (discriminant exactly zero) is a hit.
- Roots at `t ≤ 0.001` are ignored.
- An oblique ray gives the exact `t` and point from the formulas.
- `render` draws one flat sphere and two separate flat spheres over the sky.
- A zero radius, an unknown material, a missing material and a zero `hit`
  direction each produce `error: line N`, empty stdout and exit code 1.
