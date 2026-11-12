## Streaming input

`mygrep` already does everything grep promises for small test files. Now you
ask for what makes grep useful in the real world: files with hundreds of
thousands of lines, one-megabyte lines, inputs that **never end** and pipelines
where the next command stops reading early.

### Mental model: bounded memory, early answers

A streaming filter only keeps the line it is processing (plus the 8192-byte
window from the binary stage). Its memory then does not depend on the input
size, and output appears while input is still arriving.

```mermaid
---
title: Three ways to finish in a pipeline
---
flowchart LR
  yes[yes] --> grep[mygrep]
  grep --> head[head -n 3]
  grep -.->|"-q or -l: I know the answer"| stop1[Finish]
  head -.->|"closed the pipe"| stop2[Next write fails: finish]
  yes -.->|"end of input"| stop3[Finish after reading everything]
```

`yes` writes the same line forever. `yes 'y' | mygrep -q y` only finishes if
`mygrep` stops reading as soon as it finds the first line. If you read the whole
input first (`read()`, `ReadAll`, `readAllAlloc`), you will wait forever.

When the next command closes the pipe (`head -n 3` already has its three
lines), `mygrep`'s next write fails with
[EPIPE or the SIGPIPE signal](https://man7.org/linux/man-pages/man7/pipe.7.html "Writing to a pipe without readers raises SIGPIPE or returns EPIPE").
The right thing is to finish. `mygrep`'s exit status does not matter in that
case: the shell uses the status of the pipeline's last command.

### This stage's contract

- **No size limits:** large files and lines of any length are processed whole. A
  1,000,003-byte line is printed in full.
- **No loading the whole input:** with `-q` and `-l`, an infinite input finishes
  as soon as the answer is known (`-l` stops reading that input after its first
  selected line).
- **Closed pipe:** if writing to stdout fails because the reader left, `mygrep`
  finishes instead of reading on.
- **Complete output:** everything selected reaches the reader, the last line
  included; flush the buffer when you finish.
- **Exact numbers:** `-n` and `-c` count correctly even when lines cross the
  edges of your read blocks.
- Each test in this stage has 20 seconds; the large inputs are sized to pass
  comfortably in any of the three languages.

### Examples

```sh
yes 'linea de relleno' | head -n 50000 > grande.txt
printf 'aguja\n' >> grande.txt
yes 'linea de relleno' | head -n 50000 >> grande.txt
mygrep -c relleno grande.txt
mygrep -n aguja grande.txt
```

```text
100000
50001:aguja
```

A one-megabyte line (100,000 copies of `abcdefghij` without newlines, plus
`FIN`):

```sh
yes 'abcdefghij' | head -n 100000 | tr -d '\n' > larga.txt
printf 'FIN\ncorta FIN\n' >> larga.txt
mygrep -c FIN larga.txt
echo "bytes=$(( $(mygrep FIN larga.txt | wc -c) ))"
```

```text
2
bytes=1000014
```

Infinite inputs:

```sh
yes 'y' | mygrep -q y && echo "exit=0"
yes 'abc' | mygrep -n abc | head -n 3
```

```text
exit=0
1:abc
2:abc
3:abc
```

### How to implement it

- **Go:** `bufio.Scanner` has a 64 KiB per-line limit and fails with
  `token too long`; use `bufio.Reader` with `ReadBytes('\n')` or accumulate
  `ReadSlice` results. Write through `bufio.Writer`
  ([buffered output](ref:buffered-output "Collects small writes and sends them in blocks")).
  If stdout is a closed pipe, the runtime ends the program with SIGPIPE on
  write, which is what you want
  ([broken pipes](ref:broken-pipe "What happens when writing to a pipe nobody reads")).
- **Python:** `for line in f` and `readline()` have no length limit and read in
  blocks. When the pipe closes, writing raises `BrokenPipeError`: catch it and
  finish; to avoid a second error at shutdown, redirect stdout to `os.devnull`
  before exiting. If speed worries you, substring search (`in`) for patterns
  without metacharacters helps a lot.
- **Zig:** `takeDelimiterExclusive` fails with `error.StreamTooLong` if the line
  does not fit in the reader's buffer; copy the line with `streamDelimiterEnding`
  into a `std.Io.Writer.Allocating`, as in the first stage's fragment. Zig
  ignores SIGPIPE by default, so the write returns an error: do not discard it;
  finish.
- **Everywhere:** do not accumulate the whole input or output; with `-q` finish
  at the first selected line and with `-l` move on to the next input.

### Try it locally

```sh
cat > s12.sh <<'EOF'
yes 'abc' | mygrep -l b
yes 'dato' | head -n 40000 | mygrep -n dato | tail -n 1
EOF
time sh harness/run.sh < s12.sh
```

Expected: `(standard input)` and `40000:dato`, within a few seconds.

### When a test fails

- **Timeout with `yes`:** you read the whole input before processing, or
  `-q`/`-l` do not stop reading.
- **`stops-when-reader-closes` times out:** you ignore the write error and keep
  reading from `yes`.
- **`token too long`** or **`StreamTooLong`:** your reader has a line limit.
- **`bytes=` is smaller than expected:** you truncated the long line or did not
  flush the output.
- **The count is larger than 100000:** you split lines at your block edges.
- **Everything passes but slowly:** avoid copying the line several times per
  byte and consider substring search for literal patterns.

### Acceptance criteria

- `large-file-count-and-number`: 100,001-line file with exact count and line
  number.
- `very-long-line`: a 1 MB line is printed whole.
- `infinite-input-quiet`: `-q` terminates on infinite input.
- `infinite-input-list`: `-l` terminates on infinite input.
- `stops-when-reader-closes`: terminates when the next pipeline command closes.
- `large-stdin-to-pipe`: 40,000 stdin lines into a pipe without losing the last
  one.
- `redirected-stdin`: stdin redirected from a large file.
- `many-empty-lines`: 100,000 empty lines.
- `chained-filters`: three chained `mygrep` commands.
