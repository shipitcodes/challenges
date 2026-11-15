## Smooth edges with random samples

Your renderer casts one ray through the exact center of each pixel, so every
silhouette is a staircase: a pixel is either fully sphere or fully sky. Real
cameras average the light over the whole pixel. **Antialiasing** does the
same: cast several rays through random points inside the pixel and average
their colors.

Randomness has to be reproducible, or no test could compare your image.
This stage introduces the project's random number generator. It is fully
specified with integer operations, so C++, Rust and TypeScript draw
identical numbers. The next stages reuse it for diffuse bounces, glass and
the lens.

## The generator: PCG32 with a hash-style output

The generator is a 32-bit [PCG](https://www.pcg-random.org/ "Permuted congruential generator: a linear congruential step followed by an output permutation")
in the form used by the
[pcg_hash](https://jcgt.org/published/0009/03/02/ "Jarzynski and Olano, Hash Functions for GPU Rendering (JCGT 2020)")
function. All arithmetic is **unsigned 32-bit**: every `+` and `*` wraps
around modulo $2^{32}$, and `>>` is a logical (unsigned) shift.

```text
next_u32():
    state = state * 747796405 + 2891336453          (mod 2^32)
    x     = state
    word  = ((x >> ((x >> 28) + 4)) ^ x) * 277803737 (mod 2^32)
    return (word >> 22) ^ word

random():  next_u32() / 4294967296.0                 a double in [0, 1)
```

Wraparound looks different in each language (see
[wrapping multiplication](ref:wrapping-mul "Multiplication that keeps only the low 32 bits of the product")
and [unsigned shift](ref:unsigned-shift "Right shift that fills with zeros instead of the sign bit")):

- C++: use `uint32_t` for `state`, `x` and `word`. Unsigned arithmetic wraps
  by definition.
- Rust: use `u32` with `wrapping_mul` and `wrapping_add`; plain `*` panics on
  overflow in debug builds.
- TypeScript: numbers are doubles, so use `Math.imul(a, b)` for the low 32
  bits of a product, `>>>` instead of `>>`, and finish each step with
  `>>> 0` to get an unsigned value back. For example
  `state = (Math.imul(state, 747796405) + 2891336453) >>> 0`. Results of `^`
  are signed until you apply `>>> 0`.

The division by $4294967296 = 2^{32}$ is exact, so `random()` is
bit-identical everywhere.

**One stream per pixel.** Every pixel starts its own stream. With image width
`W`, the pixel in column `i` and row `j` has index `k = j × W + i`, and its
stream starts at

$$
\text{state}_0 = (\text{seed} + k \times 2654435769) \bmod 2^{32}
$$

so its first number is `next_u32()` applied to that state. Independent
streams mean that a mistake in one pixel cannot shift the random numbers of
every pixel after it, and that pixels could be rendered in any order or in
parallel.

## Sampling a pixel

With `N` samples per pixel, for every pixel:

```text
stream = start state for pixel k
sum = (0, 0, 0)
repeat N times:
    if N > 1:
        ox = random() - 0.5        draw x first
        oy = random() - 0.5        then y
    else:
        ox = 0, oy = 0             no number is drawn
    ray from `from` to pixel(i + ox, j + oy)
    sum = sum + trace(ray)
color = sum / N                    each component divided by N
```

`pixel(x, y)` is the stage 3 formula, now with fractional coordinates. With
`N = 1` nothing is drawn and the result equals every earlier stage.
`sum + trace(ray)` adds in sample order, starting from zero.

The stream order is the contract for the rest of the project. Inside one
pixel, numbers are consumed sample by sample, and within a sample in this
order:

```mermaid
---
title: Order of random numbers inside one pixel
---
flowchart LR
  start["Pixel stream starts at seed + k × 2654435769"] --> off["Sample offsets ox, oy when N > 1"]
  off --> lens["Lens point, stage 9"]
  lens --> path["Bounces: diffuse, metal, glass, stages 7 and 8"]
  path -->|next sample| off
```

## Commands in this stage

- `seed S` sets the seed, an integer from 0 to 4294967295 (default 0).
- `samples N` sets the samples per pixel, an integer from 1 to 10000
  (default 1).
- `random k n` prints the first `n` outputs of `next_u32()` for the stream of
  pixel index `k` under the current seed, as integers separated by single
  spaces on one line. `k` is an integer from 0 to 4294967295 and `n` from 1
  to 1000. It needs no image and does not affect `render`, because every
  pixel starts its stream again.
- `render` averages `N` samples per pixel as described.
- `ray i j` still prints the ray through the exact pixel center, whatever the
  sample count.

### Example

```text
random 0 3
seed 42
random 0 3
random 1 3
image 3 1
viewport 1
sphere 0.75 0 -1 0.5 flat 0.9 0.2 0.1
render
samples 8
render
```

prints

```text
129708002 582399676 1006035121
1223963391 1180595976 2715732808
3833742736 2319811273 4157672084
P3
3 1
255
221 236 255
221 236 255
242 114 80
P3
3 1
255
223 237 255
232 201 208
242 114 80
```

The middle pixel's center misses the sphere, so with one sample it is pure
sky. With eight samples some of its rays land on the sphere's left edge, and
the average becomes a blend.

![The same flat sphere rendered with one sample per pixel and with sixteen, side by side](assets/edges-before-after.png "Left: 1 sample, a staircase edge. Right: 16 samples, a smooth edge")

## Implementation direction

- Make the generator a small value type with `next_u32()` and `random()`, and
  create one per pixel inside `render`. Pass it by reference to every
  function that draws numbers.
- Draw each number into a named variable in the documented order. In C++,
  `Vec3(random(), random(), random())` does **not** fix the order:
  function arguments may be evaluated in any order. A braced list
  `Vec3{random(), random(), random()}` or separate statements are safe.
- Keep summing in linear color; quantize to bytes only after the division.

## Try it locally

```sh
printf 'image 32 24\nsphere 0 0 -1 0.5 flat 0.9 0.2 0.1\nsamples 16\nrender\n' | ./.shipcode/app > smooth.ppm
```

## Debugging tips

- `random` matches but images do not: check the per-pixel start state, the
  `k = j × W + i` index, and that `N = 1` draws nothing.
- The first numbers are wrong in TypeScript: a product overflowed 2^53 or a
  `>>` kept the sign; use `Math.imul` and `>>>`.
- Rust panics with "attempt to multiply with overflow": use the wrapping
  methods.
- Edges look noisy but shifted: `ox` and `oy` must be `random() - 0.5`, drawn
  in the order x then y.
- Every pixel has the same noise pattern: you reused one stream for the
  whole image or forgot to add `k × 2654435769`.

## Acceptance criteria

- `random` prints the PCG32 outputs of pixel 0 with the default seed.
- Every pixel and seed starts its own stream, including seed 4294967295.
- Two samples on a 3×2 image are jittered and averaged.
- Sixteen samples smooth a sphere silhouette.
- A different seed changes the jittered edges.
- A scene with spheres and a plane is antialiased with eight samples.
- Sky-only renders average their samples.
- `ray` stays at the pixel center while sampling.
- Zero samples, a fractional sample count, a seed above 4294967295, and a
  `random` count of zero each produce `error: line N`, empty stdout and exit
  code 1.
