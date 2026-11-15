## A real lens, and the final scenes

Your renderer already has every material, lights, shadows and antialiasing.
Its camera is still a pinhole: every ray starts at exactly the same point, so
everything is in focus. Real lenses have an **aperture**. Rays start
anywhere on a small disk and converge on one plane, the **focus distance**,
so objects on that plane are sharp and everything nearer or farther blurs.
This stage adds that
[depth of field](https://en.wikipedia.org/wiki/Depth_of_field "The range of distances that appear acceptably sharp in an image")
and then renders the heaviest scenes of the project.

## The thin-lens camera

The stage 3 formulas already place the viewport at distance `focus` and
scale its height by `focus`. Until now `focus` was 1. The `lens radius focus`
command sets both values:

- `focus` moves the plane where rays converge. The field of view does not
  change, because the viewport grows with the distance.
- `radius` is the radius of the lens disk, in scene units. With radius 0 the
  camera is a pinhole and draws no random numbers.

Compute once per render `disk_u = u × radius` and `disk_v = v × radius`.
Then, for each sample, after the pixel offsets of stage 6:

```text
if radius > 0:
    (dx, dy) = random_in_unit_disk()
    origin   = (from + disk_u × dx) + disk_v × dy
else:
    origin   = from
direction = pixel(i + ox, j + oy) - origin
```

and the point on the disk is drawn by rejection:

```text
random_in_unit_disk():
    loop:
        x = -1 + 2 * random()          x first, then y
        y = -1 + 2 * random()
        if x * x + y * y < 1: return (x, y)
```

Every ray of a pixel aims at the same point on the focus plane, so a point on
that plane lands in the same pixel whatever the lens sample. That is why it
stays sharp. The lens numbers come after the sample offsets and before the
path bounces (see the stage 6 diagram). With one sample per pixel there is
no pixel offset, but the lens is still sampled.

`ray i j` keeps printing the pinhole ray from `from` to the pixel center,
which now lies on the focus plane, so its direction scales with `focus`.

### Example

```text
image 4 2
ray 0 0
lens 0.1 2
ray 0 0
```

prints

```text
0.000000 0.000000 0.000000 -1.500000 0.500000 -1.000000
0.000000 0.000000 0.000000 -3.000000 1.000000 -2.000000
```

With `focus 2` the viewport is twice as far and twice as large, so the
direction doubles. The lens radius does not affect `ray`.

![The same three-sphere scene focused on the near red sphere and on the far blue sphere](assets/focus-near-far.png "Left: focus 1.45, the near sphere is sharp. Right: focus 4.3, the far sphere is sharp")

## Commands in this stage

- `lens radius focus` sets the lens radius (0 or greater) and the focus
  distance (greater than 0). The default is `lens 0 1`, which keeps every
  earlier image unchanged.

## Performance

The last two tests are the heaviest scenes: a showcase with every feature at
32 samples per pixel, and a field of 124 spheres at 24 samples with eight
bounces. The time limit is **30 seconds per test**, far more than a
reasonable implementation needs. The reference solutions take about 1 second
of CPU in TypeScript and well under 0.1 seconds in C++ and Rust. The tests
check the image, not your speed, so do not tune for the sandbox. Use the
limit as a safety net, and measure on your own machine:

```sh
time ./.shipcode/app < scene.txt > out.ppm
```

Where the time goes, roughly in order:

- **The scene query.** Each bounce tests every object, and shadow rays test
  them again for each light. Avoid any work in `hit_sphere` that does not
  depend on the ray; precompute `radius × radius` if you like (the value is
  the same).
- **Allocations.** Vectors are three doubles. Pass them by value (C++,
  Rust); in TypeScript, plain object literals are fast, but avoid creating
  arrays or closures per ray.
- **Build flags.** The starters already compile C++ with `-O2` and Rust with
  `-C opt-level=3`. A debug build is many times slower. Never add
  `-ffast-math`: it changes rounding and breaks the expected images.
- **Going further.** A bounding volume hierarchy (BVH) makes the query
  logarithmic in the number of objects, and the independent per-pixel streams
  let you render rows in parallel threads. Neither is needed to pass, and the
  output must stay in pixel order.

To see what your renderer can do, render the showcase at a larger size. The
picture below is the `final-showcase-scene` test at 256×192 with 256
samples:

![A glass sphere in front of a red diffuse sphere and a polished metal sphere, with soft depth of field](assets/showcase-large.png "The final showcase scene rendered at 256×192 with 256 samples per pixel")

## Implementation direction

- Store `radius` and `focus` in the scene state, and compute `disk_u` and
  `disk_v` with the rest of the camera at the start of `render`.
- Draw the lens point inside the sample loop, after `ox` and `oy` and before
  calling `trace`.
- Profile before optimizing. The usual surprise is a function you call far
  more often than you thought.

## Try it locally

```sh
printf 'image 64 48\ncamera 0 0.3 1 0 0 -1 0 1 0\nviewport 1.2\nsamples 32\nlens 0.25 1.45\nplane 0 -0.5 0 0 1 0 diffuse 0.5 0.6 0.4\nsphere -0.55 -0.2 -0.4 0.3 diffuse 0.9 0.3 0.2\nsphere 0.1 0 -1.6 0.5 metal 0.8 0.8 0.8 0\nsphere 1.1 0 -3.2 0.5 diffuse 0.2 0.4 0.9\nrender\n' | ./.shipcode/app > focus.ppm
```

## Debugging tips

- The whole image blurs: the ray must aim at the pixel point on the focus
  plane, `pixel(...) - origin`, not along the pinhole direction from the new
  origin.
- The focus is right but the field of view changes with `focus`: the viewport
  height must be `viewport × focus`, and the corner uses `w × focus`.
- Images match with radius 0 but not with a lens: check the draw order
  (offsets, then disk x, then disk y) and the strict `< 1` test.
- `lens-with-single-sample` fails while other lens tests pass: with one
  sample there are no offsets, but you must still draw the lens point.
- A heavy test times out locally: confirm the release build flags and look
  for per-ray allocations or repeated camera setup.

## Acceptance criteria

- `ray` places the viewport at the focus distance (directions scale with
  `focus`) and ignores the lens radius.
- With one sample per pixel the lens is still sampled.
- Focusing on the near sphere keeps it sharp and blurs the far ones.
- Moving the focus to the far sphere sharpens it and blurs the foreground.
- The final showcase scene renders with every feature enabled.
- The 124-sphere scene renders within the time limit.
- A negative lens radius and a focus distance of 0 each produce
  `error: line N`, empty stdout and exit code 1.
