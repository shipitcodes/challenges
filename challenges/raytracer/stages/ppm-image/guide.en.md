## From numbers to pixels

You already read scene lines, compute with vectors and print exact decimals.
Now your program writes its first **image**. Two pieces are needed: a rule
that turns a linear color channel into a byte, and a writer for the simplest
image format there is.

## Linear color, gamma and bytes

Inside the renderer a color is three doubles in **linear** space: `0` is
black, `1` is full intensity, and light adds up (two lamps give twice the
energy). Screens do not expect linear values. They expect values encoded
with a [gamma curve](https://en.wikipedia.org/wiki/Gamma_correction "Non-linear encoding that spends more byte values on dark tones, matching how we perceive brightness").
This project uses **gamma 2**: encode with a square root. It is close to the
real sRGB curve and needs only `sqrt`, which keeps every language
bit-identical.

Each channel `c` becomes a byte like this, in this order:

1. `g = sqrt(c)` if `c > 0`, otherwise `g = 0` (negative values become black).
2. If `g > 0.999`, set `g = 0.999`.
3. `byte = floor(256 * g)`, an integer from 0 to 255.

The factor is 256, not 255. With 256, every byte value covers an interval of
the same width, and the clamp at 0.999 keeps `1.0` and anything brighter at 255. For example `c = 0.25` gives `g = 0.5` and byte `128`, and `c = 1` gives
`255`. Use your language's [floor](ref:floor "Rounds down to the nearest integer").
Truncation gives the same result here because `g` is never negative, but
rounding to nearest does not.

## The PPM P3 format

[PPM](https://netpbm.sourceforge.net/doc/ppm.html "Netpbm's portable pixmap: a tiny header followed by RGB samples; P3 is the plain-text variant")
"P3" is plain text: a header, then the pixels.

```text
P3
<width> <height>
255
<r> <g> <b>        one line per pixel
```

Pixels go row by row from the **top** row to the bottom row, and left to right
within a row. In this project every pixel is on its own line, written as
three bytes separated by single spaces. There are no comments, no trailing
spaces, and the last line ends with `\n`. Any image viewer that reads PPM
(GIMP, macOS Preview, many online converters) can open the output.

## Commands in this stage

- `image W H` sets the size used by later image commands. `W` and `H` are
  integers from 1 to 4096 written with digits only (`3.0` is not valid). A
  later `image` line replaces the earlier one.
- `color r g b` prints the three bytes for a linear color as `R G B`,
  using the rule above. The three values may be any numbers, including
  negative ones and values above 1.
- `gradient` prints a complete PPM **test pattern** of the current size. The
  pixel in column `i` (0 to W−1, left to right) and row `j` (0 to H−1, top to
  bottom) has linear color

$$
\left(\frac{i + 0.5}{W},\ \frac{j + 0.5}{H},\ 0\right)
$$

computed exactly as `(i + 0.5) / W`, then converted with the byte rule.
Each pixel is sampled at its center, so even a 1×1 image is well defined.
Red grows to the right and green grows downward.

`gradient` before any `image` line is an error. All earlier commands keep
working, and outputs appear in input order, so a query result can come before
or after an image.

### Example

```text
color 0.25 0.5 2
image 3 2
gradient
```

prints

```text
128 181 255
P3
3 2
255
104 128 0
181 128 0
233 128 0
104 221 0
181 221 0
233 221 0
```

The first pixel is `(0.5/3, 0.5/2, 0) = (0.1667, 0.25, 0)`. Its square roots
are `0.408` and `0.5`, which give bytes `104` and `128`.

![Test pattern of 28 by 20 pixels, red increasing to the right and green increasing downward](assets/test-pattern.png "The 28×20 test pattern from the tests, enlarged 8 times")

## Implementation direction

- Write `to_byte(c)` once; every image from now on goes through it.
- Build the whole image as text in your output buffer, then let the existing
  error handling decide whether anything is printed.
- Loop rows on the outside and columns on the inside.
- Store the image size in the scene state; later stages read it.

## Try it locally

```sh
printf 'image 28 20\ngradient\n' | ./.shipcode/app > pattern.ppm     # C++, Rust
printf 'image 28 20\ngradient\n' | node src/index.ts > pattern.ppm   # TypeScript
```

Open `pattern.ppm`: black at the top left, red at the top right, green at the
bottom left, yellow at the bottom right.

## Debugging tips

- Some bytes are one lower than expected, for example `127` where the test
  says `128`: you used `255.999` or `255` instead of `256`.
- Values off by one in about half the pixels: you rounded instead of taking
  the floor.
- The image is upside down: rows must start at the top (`j = 0`).
- Dark bytes are far too dark: you forgot the square root (gamma).
- A viewer refuses the file: check the header has three lines and that each
  pixel line has exactly three numbers.

## Acceptance criteria

- `color` applies the square root, then the 0.999 clamp, then `floor(256 × g)`.
- Negative channels become 0 and channels of 1 or more become 255.
- `gradient` writes the P3 header and one pixel per line, rows from the top,
  for 4×3, 1×1, 28×20 and 3×7 images.
- The most recent `image` line sets the size.
- Query results and images appear in input order.
- `gradient` before `image`, a zero size, a fractional size and a width above
  4096 each produce `error: line N`, empty stdout and exit code 1.
