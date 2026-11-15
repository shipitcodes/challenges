## Transparent objects and real light sources

Your path tracer handles matte and metal surfaces lit by the sky. This stage
adds the two remaining ingredients of the classic look: **glass**, which
bends light as it enters and leaves, and **point lights**, whose light is
blocked by objects to form **shadows**.

## Glass: refraction, total internal reflection and Schlick

When light crosses from a medium with index $\eta$ into one with index
$\eta'$ it bends according to
[Snell's law](https://en.wikipedia.org/wiki/Snell%27s_law "η sin θ = η′ sin θ′: the relation between incoming and refracted angles"),
$\eta \sin\theta = \eta' \sin\theta'$. A `glass ior` material has index `ior`
inside and 1 outside, so the ratio $\eta / \eta'$ is `1 / ior` when the ray
enters (`front` is true) and `ior` when it leaves. If `ratio × sin θ > 1` no
refracted ray exists: that is **total internal reflection**. Even when
refraction is possible, glass reflects part of the light, more at grazing
angles. The
[Schlick approximation](https://en.wikipedia.org/wiki/Schlick%27s_approximation "A polynomial approximation of Fresnel reflectance: R0 + (1 − R0)(1 − cos θ)^5")
gives that fraction, and the renderer uses it as a probability.

The glass scatter, in this order:

```text
ratio = front ? 1 / ior : ior
ud    = unit(d)
cos   = min(dot(-ud, normal), 1)
sin   = sqrt(1 - cos * cos)
if ratio * sin > 1:                       total internal reflection
    dir = reflect(ud, normal)             no random number is drawn
else if schlick(cos, ratio) > random():   one number is drawn
    dir = reflect(ud, normal)
else:
    dir = refract(ud, normal, ratio)
return trace(p, dir, depth - 1)           clear glass absorbs nothing
```

With the helper functions

```text
refract(uv, n, ratio):
    cos  = min(dot(-uv, n), 1)
    perp = (uv + n × cos) × ratio
    par  = n × (-sqrt(abs(1 - dot(perp, perp))))
    return perp + par

schlick(cos, ratio):
    r0 = (1 - ratio) / (1 + ratio)
    r0 = r0 * r0
    m  = 1 - cos
    m2 = m * m
    m5 = (m2 * m2) * m                     the fifth power, by multiplication
    return r0 + (1 - r0) * m5
```

`pow(m, 5)` would be shorter, but `pow` is not guaranteed to round the same
way in every language; three multiplications are.

## Point lights and shadow rays

`light px py pz r g b` is a point that emits the color `(r, g, b)`. Values may
exceed 1 because light falls off with the square of the distance. Lights are
not objects: rays never hit them and they do not take object indices. Only
**diffuse** surfaces receive direct light; mirrors and glass show lights only
through what they reflect or transmit.

For a point `p` with face normal `n`, the direct light is a sum over the
lights in declaration order:

```text
direct = (0, 0, 0)
for each light:
    to = light.pos - p
    d2 = dot(to, to)
    if d2 == 0: skip this light
    c  = dot(n, unit(to))
    if c > 0 and the shadow ray is clear:
        direct = direct + light.color × (c / d2)
```

The **shadow ray** starts at `p` with direction `to` (not normalized), so the
light is exactly at `t = 1`. It is clear when no object is hit with
`0.001 < t < 1`: objects beyond the light do not block it. Every object
casts a shadow, glass included (a simplification).

Diffuse surfaces now return

```text
albedo × (direct(p, normal) + incoming)
```

where `incoming` is the bounced ray from stage 7. Direct light draws no
random numbers. With no lights, `direct` is zero and every earlier image is
unchanged.

## Commands in this stage

- `glass ior` is a new material; `ior` must be greater than 0.
- `light px py pz r g b` adds a point light; the color values must be 0 or
  greater.
- `schlick cos ratio` prints `schlick(cos, ratio)`.
- `refract ux uy uz nx ny nz ratio` prints `refract(u, n, ratio)`, or
  `total-internal-reflection` when `ratio × sin > 1`. `u` and `n` are used as
  given: pass unit vectors with `u` pointing against `n`, as the tests do.
- `direct px py pz nx ny nz` prints the direct light at point `p` for normal
  `n`, using the current lights and objects.

### Example

```text
schlick 0.5 1.5
refract 0.6 -0.8 0 0 1 0 0.666667
refract 0.8 -0.6 0 0 1 0 1.5
light 0 2 0 4 4 4
direct 0 0 0 0 1 0
sphere 0 1 0 0.25 flat 1 1 1
direct 0 0 0 0 1 0
```

prints

```text
0.070000
0.400000 -0.916515 0.000000
total-internal-reflection
1.000000 1.000000 1.000000
0.000000 0.000000 0.000000
```

Entering glass at 37° from the normal, the ray bends to about 24°. Leaving
glass at 53° is impossible (`1.5 × 0.8 = 1.2 > 1`). The light of intensity 4
at distance 2 gives `4 × 1 / 4 = 1`, until a sphere at height 1 blocks it.

![A red sphere on a grey floor lit by one point light, with a sharp black shadow](assets/hard-shadow.png "Direct light only, depth 1: the shadow ray decides every floor pixel")

![A glass sphere, a red diffuse sphere and a metal sphere on a floor under two lights](assets/lit-scene.png "Glass, diffuse and metal with two lights, 32×24 pixels with 8 samples")

## Implementation direction

- Add glass as a third scattering case next to diffuse and metal; it needs
  `front` from the hit record.
- Reuse the scene query for shadow rays with `tmax = 1`. Any hit means
  blocked, so you may stop at the first one.
- Write `refract` and `schlick` as free functions so the queries print
  exactly what the renderer uses.
- With `depth 1` a diffuse surface shows direct light only: an easy way to
  check shadows before bounces add noise.

## Try it locally

```sh
printf 'image 32 24\ncamera 0 1 1.5 0 0 -1 0 1 0\nviewport 1.2\nsky 0.05 0.05 0.08 0.1 0.1 0.15\ndepth 1\nplane 0 -0.5 0 0 1 0 diffuse 0.8 0.8 0.8\nsphere 0 0 -1 0.5 diffuse 0.9 0.3 0.2\nlight 1.5 2 0 6 6 6\nrender\n' | ./.shipcode/app > shadow.ppm
```

## Debugging tips

- Glass looks like a black ball: you used `ior` instead of `1 / ior` when
  entering, or forgot to flip the ratio when `front` is false.
- Glass is fine with one sample but not with eight: draw the random number
  only when refraction is possible, after the total internal reflection test.
- Objects behind a light still cast shadows on it: the shadow ray must stop at
  `t < 1`; do not normalize its direction.
- Shadows have speckles: shadow rays need `tmin = 0.001` like every other
  ray.
- Lit surfaces are too bright by a factor: divide by `d2`, the squared
  distance, after multiplying the cosine.

## Acceptance criteria

- `schlick` matches at several angles, with the fifth power computed by
  multiplication.
- `refract` leaves a head-on ray unchanged and bends an oblique ray toward
  the normal when entering glass.
- Total internal reflection is detected when leaving glass at a steep angle.
- `direct` weights light by the cosine and the inverse square of the
  distance.
- An object between the point and the light blocks it, while objects beyond
  the light do not.
- Visible lights add up and lights behind the surface are skipped.
- `render` shows a hard shadow with depth 1, a glass sphere, and a lit scene
  that combines every material.
- An index of refraction of 0 and a negative light color each produce
  `error: line N`, empty stdout and exit code 1.
