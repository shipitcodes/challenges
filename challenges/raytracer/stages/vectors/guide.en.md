## Your renderer starts with a vector calculator

By the end of this project your program reads a text **scene** (camera,
spheres, planes, materials, lights) and prints an image. Every stage adds
commands to the same scene language, and the earlier commands keep working.
This first stage builds the piece everything else depends on: three-component
vectors and the arithmetic you will use for positions, directions and colors.

You build it as a tiny calculator. Each input line is a command; each query
prints one line of numbers. Because the tests compare text byte by byte, this
stage also fixes the **numeric rules** of the whole project: how numbers are
read, how they are computed and how they are printed.

## How the program is run

- The test sends the whole scene on **standard input**. Your program reads it
  to the end, processes the lines in order and writes results to
  **standard output**.
- One line, one command: a lowercase command name followed by arguments,
  separated by one or more spaces or tabs. Leading and trailing blanks are
  ignored, and so is a final `\r` (Windows line endings).
- Blank lines are ignored. A line whose first word starts with `#` is a
  comment.
- Queries print their result immediately, in input order. If every line is
  valid, exit with code 0.
- On the first invalid line, print **nothing** to stdout, write
  `error: line N: <message>` to stderr and exit with code 1. `N` counts every
  physical line from 1, including comments and blank lines. The message after
  the colon is up to you. Simplest approach: collect the output in memory and
  write it only at the end.

The starter for your language already does the reading, line splitting,
tokenizing, comment skipping and error printing. Every command answers
`error: line 1: implementa el comando 'add'`, so the starter **fails every test
on purpose** until you implement the commands. Run one scenario locally from
the project root (C++ and Rust: run the `build` command from `shipcode.yml`
first):

```sh
printf 'add 1 2 3 4 5 6\nunit 1 2 2\n' | ./.shipcode/app      # C++, Rust
printf 'add 1 2 3 4 5 6\nunit 1 2 2\n' | node src/index.ts    # TypeScript
```

## Numbers in, numbers out

**Input numbers** follow one small grammar: an optional `-`, one or more
digits, and optionally a `.` followed by one or more digits. `3`, `-0.5` and
`12.25` are numbers; `+1`, `.5`, `1.`, `1e3`, `nan` and `inf` are not, and are
an error. Validate the token first, then convert it with your language's
[standard number parser](ref:parse-double "Converts decimal text to the nearest double").
All three tracks round decimal text to the nearest double. Tests keep every
value between −1000 and 1000, so you never need to handle overflow.

**Arithmetic** uses IEEE-754
[double precision](https://standards.ieee.org/ieee/754/6210/ "The 64-bit binary floating-point format used by C++ double, Rust f64 and JavaScript numbers")
(`double`, `f64`, `number`). The assessed computations use only `+ − × ÷` and
[square root](ref:sqrt "Correctly rounded square root of a double"). IEEE 754
requires these five operations to be correctly rounded, so C++, Rust and
JavaScript produce the same bits. Avoid `pow`, trigonometry, `fma` and
`mul_add`. In C++ the build uses `-ffp-contract=off` so the compiler never
fuses `a * b + c` into a single, differently rounded instruction.

**Output numbers** have exactly six decimals, rounded to nearest:
`%.6f` with `snprintf` in C++, `format!("{:.6}", x)` in Rust, `x.toFixed(6)`
in TypeScript (see [fixed-decimal formatting](ref:fixed-format "Prints a number with a fixed count of decimals")).
These three only disagree when a value is exactly halfway between two
six-decimal results. Every test was generated so that never happens. One extra
rule: a result that prints as `-0.000000` must print as `0.000000` (negative
zero and tiny negative values both appear in this project).

Vector results print as three numbers separated by single spaces; scalar
results print as one number. Every line ends with `\n`.

## Commands in this stage

Write $\mathbf{a} = (a_x, a_y, a_z)$ and $\mathbf{b} = (b_x, b_y, b_z)$. Each
command takes exactly the arguments listed; any other count is an error.

- `add ax ay az bx by bz` → $(a_x + b_x,\ a_y + b_y,\ a_z + b_z)$
- `sub ax ay az bx by bz` → $(a_x - b_x,\ a_y - b_y,\ a_z - b_z)$
- `mul ax ay az bx by bz` → $(a_x b_x,\ a_y b_y,\ a_z b_z)$, the
  component-wise product you will use to tint light by a surface color
- `scale ax ay az s` → $(a_x s,\ a_y s,\ a_z s)$
- `dot ax ay az bx by bz` → $(a_x b_x + a_y b_y) + a_z b_z$, added left to
  right
- `cross ax ay az bx by bz` →
  $(a_y b_z - a_z b_y,\ a_z b_x - a_x b_z,\ a_x b_y - a_y b_x)$
- `length ax ay az` → $\sqrt{\mathbf{a} \cdot \mathbf{a}}$
- `unit ax ay az` → $(a_x / L,\ a_y / L,\ a_z / L)$ with
  $L = \text{length}(\mathbf{a})$. Each component is divided by $L$. If
  $L = 0$ the line is an error.
- `lerp ax ay az bx by bz t` → per component $(1 - t)\,a + t\,b$, that is
  `(1 - t) * ax + t * bx`. With `t = 0` you get **a**, with `t = 1` you get
  **b**. The sky in stage 3 is a `lerp` between two colors.

The [dot product](https://en.wikipedia.org/wiki/Dot_product "Sum of component products; zero for perpendicular vectors")
measures how aligned two directions are. The
[cross product](https://en.wikipedia.org/wiki/Cross_product "A vector perpendicular to both inputs, following the right-hand rule")
builds a perpendicular direction, which the camera uses to find "right" and
"up".

### Example

```text
add 1 2 3 4 5 6
scale 1 -2 3 0.5
dot 1 2 3 4 5 6
cross 1 0 0 0 1 0
length 1 2 2
unit 1 2 2
lerp 1 1 1 0.5 0.7 1 0.25
scale 0 1 0 -1
```

prints

```text
5.000000 7.000000 9.000000
0.500000 -1.000000 1.500000
32.000000
0.000000 0.000000 1.000000
3.000000
0.333333 0.666667 0.666667
0.875000 0.925000 1.000000
0.000000 -1.000000 0.000000
```

The last line shows the negative-zero rule: `0 × −1` is `−0`, printed as
`0.000000`.

An error stops everything:

```text
add 1 2 3 4 5 6
# a comment
unit 0 0 0
```

prints nothing on stdout, writes `error: line 3: cannot normalize a
zero-length vector` (any message) on stderr, and exits with code 1.

## Implementation direction

- Make one small vector type with the nine operations. You will call them
  millions of times later, so keep them as plain functions or methods on a
  value type (a struct with three doubles, a small class, or a plain object).
- Write one function that turns a token into a double and rejects anything
  outside the grammar, and one function that formats a double with the
  negative-zero rule. Every later stage reuses both.
- Check the argument count before converting arguments.
- Follow the formulas exactly as written, including the grouping in `dot`.
  The tests leave a safety margin, so a different grouping almost always
  prints the same digits. The written order is the one the expected outputs
  were generated with.

## Debugging tips

- `1e3` accepted? Your parser is more permissive than the grammar: check the
  characters yourself before calling the library parser.
- `-0.000000` in your output? Apply the zero rule after formatting.
- `0.300000` expected but `0.30000000000000004` printed? You printed the
  shortest representation instead of six fixed decimals.
- Error test fails with output on stdout? Earlier valid lines printed before
  the bad line. Buffer the output.
- Wrong line number? Count comments and blank lines too, starting at 1.

## Acceptance criteria

- `add` and `sub` work component by component.
- `scale` multiplies by a number, and `mul` multiplies component by component.
- `dot` handles orthogonal and negative cases.
- `cross` follows the right-hand rule, and parallel vectors give zero.
- `length` and `unit` are correct, including `unit` of an axis vector.
- `lerp` returns the endpoints at `t = 0` and `t = 1` and blends in between.
- Every number prints with exactly six decimals, correctly rounded.
- `-0.000000` never appears; `0.000000` is printed instead.
- Comments, blank lines, tabs, repeated spaces and CRLF endings are accepted.
- An unknown command, a wrong argument count, a number outside the grammar
  (`1e3`), and `unit 0 0 0` each produce `error: line N`, empty stdout and
  exit code 1.
