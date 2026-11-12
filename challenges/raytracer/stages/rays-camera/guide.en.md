## One ray per pixel

You can already write an image. Now each pixel gets its color by looking into
a 3D world. A **ray** is a half-line with an origin $\mathbf{o}$ and a
direction $\mathbf{d}$; its points are $\mathbf{o} + t\,\mathbf{d}$ for
$t > 0$. The **camera** decides, for every pixel, which ray to cast. With no
objects yet, every ray sees the sky, so this stage renders a sky gradient and
lets you print individual rays to check the geometry.

## The camera model

The camera sits at `from` and looks at `at`; `up` says which way is up. From
those three points, using your stage 1 operations, build an orthonormal
basis:

- $\mathbf{w} = \text{unit}(\text{from} - \text{at})$ points **backward**,
  out of the screen;
- $\mathbf{u} = \text{unit}(\text{up} \times \mathbf{w})$ points **right**;
- $\mathbf{v} = \mathbf{w} \times \mathbf{u}$ points **up** (already unit
  length).

In front of the camera, at distance `focus` along $-\mathbf{w}$, lies the
**viewport**: a rectangle you can think of as the window the image is painted
on. Its height is `viewport × focus` and its width keeps the pixels square.
`focus` is always 1 until the last stage adds a lens. There is no
field-of-view angle: angles need `tan`, which is not bit-identical across
languages. A viewport height of 2 at distance 1 is a 90° vertical field of
view; smaller values zoom in.

![The camera at from with the u, v and w vectors, the viewport rectangle in front of it, its upper-left corner, the first pixel center p00 and the steps du and dv](assets/camera-geometry.svg "The viewport sits at distance focus along −w; pixel centers start at p00")

## Exact formulas

Compute these in this order (`W`, `H` are the image size; "× s" scales a
vector by a number and "/ W" divides each component):

```text
h      = viewport * focus
width  = (h * W) / H
vu     = u × width
vv     = v × (-h)
du     = vu / W
dv     = vv / H
corner = ((from - w × focus) - vu × 0.5) - vv × 0.5
p00    = corner + (du + dv) × 0.5
pixel(x, y) = (p00 + du × x) + dv × y
```

The ray for column `i` and row `j` starts at `from` and points to the pixel
center: direction `pixel(i, j) - from`. The direction is **not**
normalized. Its length matters later, because `t` is measured in units of the
direction.

The sky color for a ray with direction $\mathbf{d}$ blends two colors with
your stage 1 `lerp`:

$$
a = 0.5\,(\text{unit}(\mathbf{d})_y + 1), \qquad
\text{color} = \text{lerp}(\text{bottom}, \text{top}, a)
$$

Compute `a` as `0.5 * (y + 1)`. Straight down gives the `bottom` color and
straight up gives `top`. The default sky goes from white `(1, 1, 1)` to blue
`(0.5, 0.7, 1)`.

## Commands in this stage

- `camera fx fy fz ax ay az ux uy uz` sets `from`, `at` and `up`. The default
  is `camera 0 0 0 0 0 -1 0 1 0`: at the origin, looking down −z, with +y up.
  It is an error if `from` equals `at` (zero length), or if `up` is parallel
  to the view direction (the cross product has zero length). Check both when
  the line is read.
- `viewport V` sets the viewport height (default 2). It must be greater than 0.
- `sky r1 g1 b1 r2 g2 b2` sets the `bottom` and `top` colors. All six values
  must be 0 or greater.
- `ray i j` prints the ray through the center of pixel column `i`, row `j`
  as six numbers: `ox oy oz dx dy dz`. `i` and `j` are integers with
  `0 ≤ i < W` and `0 ≤ j < H`. An `image` line is required first.
- `render` prints a PPM of the current image size. Every pixel is the color
  of its ray converted with the stage 2 byte rule. An `image` line is required
  first.

The camera, viewport, sky and image size can appear in any order before the
query that uses them. Each query uses the current state.

### Example

```text
image 4 2
ray 0 0
ray 3 1
camera 0 0 0 0 0 -1 0 1 0
image 2 2
render
```

prints

```text
0.000000 0.000000 0.000000 -1.500000 0.500000 -1.000000
0.000000 0.000000 0.000000 1.500000 -0.500000 -1.000000
P3
2 2
255
206 227 255
206 227 255
236 244 255
236 244 255
```

With a 4×2 image the viewport is 4 wide and 2 tall, so each pixel is 1×1:
the top-left center is 1.5 left and 0.5 up from the viewport center at
`(0, 0, -1)`. In the 2×2 render the top row looks higher up and is bluer.

## Implementation direction

- Recompute the camera values (`du`, `dv`, `p00`) at the start of each
  `render` or `ray` command from the current state; a later `image`,
  `camera` or `viewport` line must take effect.
- Keep a `trace(origin, direction)` function that returns a linear color.
  Today it returns the sky; the next stages add objects and materials.
- Pass the pixel coordinates to `pixel(x, y)` as doubles. In stage 6 they
  become fractional.

## Try it locally

```sh
printf 'image 32 24\ncamera 0 0 0 0 0.3 -1 1 1 0\nrender\n' | ./.shipcode/app > sky.ppm
```

A tilted `up` vector rolls the horizon diagonally.

![Sky gradient seen by a camera whose up vector is tilted, so the horizon runs diagonally](assets/sky-roll.png "The rolled camera from the tests at 32×24")

## Debugging tips

- Directions mirrored left-right: you swapped the arguments of a cross
  product. It is `up × w` and then `w × u`.
- Directions mirrored up-down: `vv` must use `-h`, because rows grow
  downward.
- Rays off by half a pixel: `p00` adds half of `du + dv` to the corner.
- Stretched images with non-square sizes: `width = (h * W) / H`, and `du`
  divides by `W` while `dv` divides by `H`.
- The whole sky is one color: you used the unnormalized `d.y` in the sky
  formula instead of `unit(d).y`.

## Acceptance criteria

- `ray` prints the origin and the unnormalized direction to the pixel center
  for the default camera, stepping right across columns and down across rows.
- `viewport` changes the field of view.
- `camera` builds the basis from position, target and up vector, including a
  rolled up vector.
- `render` draws the default sky, a custom sky, a rolled camera and a wide
  image with square pixels.
- A camera with `from = at`, an up vector parallel to the view, a ray outside
  the image, `render` without `image`, and `viewport 0` each produce
  `error: line N`, empty stdout and exit code 1.
