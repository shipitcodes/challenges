## Your first Unix filter

In this project you build `mygrep`, your own version of
[grep](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/grep.html "POSIX utility that selects the input lines matching a pattern").
By the end it will search files and directories, with combinable flags, your
own pattern engine, binary detection, streaming reads and color. In this first
stage you build the essentials: take a pattern as an argument, read stdin line
by line, print the lines that contain that text and report the result through
the exit status.

### How your program is run

The tests do not call a function of yours: they run shell **scenarios**, just as
you would in a terminal. The starter's harness (`harness/run.sh`) puts your
program on the `PATH` as `mygrep`, creates an empty working directory and runs
the scenario with `sh -e`. This is the first scenario of the stage:

```sh
printf 'sol\nluna\ngirasol\n' | mygrep sol
```

The scenario's whole standard output and its exit status are compared byte for
byte. Here the expected output is this, with status 0:

```text
sol
girasol
```

Three details of the environment worth knowing now:

- `LC_ALL=C`: the environment does not interpret UTF-8. For `mygrep`, text is
  **bytes**, and every stage compares it that way.
- Each command's stdin is `/dev/null` unless the scenario uses a pipe (`|`) or a
  redirection (`<`).
- `sh -e` stops the scenario at the first failing command that nobody catches.
  When a test expects a non-zero status, the scenario shows it like this:
  `mygrep something || echo "exit=$?"`.

The starter is unfinished on purpose: it writes `error: implementa mygrep ...`
to stderr and exits 1, so every test fails until you finish this stage.

### Mental model: a line filter

```mermaid
---
title: mygrep as a filter
---
flowchart LR
  stdin[stdin: bytes] --> split[Cut into lines at each byte 10]
  split --> test{Does the line contain the pattern?}
  test -- yes --> out[stdout: line + newline]
  test -- no --> drop[Dropped]
  out --> status[At the end: 0 if something printed, 1 if not]
  drop --> status
```

A filter does not need the whole input before it starts working: each line is
decided on its own. Design your reading that way from the start; the streaming
stage has infinite inputs and 1 MB lines.

### This stage's contract

- **Invocation:** `mygrep PATTERN`. The only argument is the pattern; input
  arrives on stdin.
- **Line:** the bytes up to a newline (`\n`, byte 10), not including it. If the
  input ends without `\n`, the final bytes still form a line. Empty input has
  zero lines.
- **Selection:** a line is selected if it contains the pattern's bytes
  contiguously, at any position. Case matters. The empty pattern is contained in
  every line, even an empty one.
- **Output:** each selected line, in input order, followed by `\n` even if the
  input lacked it. Nothing else on stdout.
- **Exit status:** `0` if you selected at least one line; `1` otherwise.
- **Pattern scope:** in this stage patterns only contain letters, digits, spaces
  and signs such as `- _ : / = , ;`. The characters `. [ ] * ^ $ \ + ? ( ) { } |`
  get their own rules in milestone 3; this stage's tests do not use them.

### Examples

Input order and duplicates:

```sh
printf 'b: ok\na: ok\nc: fail\nb: ok\n' | mygrep ok
```

```text
b: ok
a: ok
b: ok
```

Without matches, stdout stays empty and the status is 1:

```sh
printf 'uno\ndos\ntres\n' | mygrep cuatro || echo "exit=$?"
```

```text
exit=1
```

A final line without a newline is printed with one:

```sh
printf 'uno\ndos' | mygrep dos
```

```text
dos
```

### Edge cases

- `mygrep something` without a pipe reads `/dev/null`: zero lines, status 1.
- `mygrep ''` selects every line, empty ones included.
- `é` in UTF-8 is two bytes (`303 251` in octal). Searching for `é` means
  searching for those two bytes. If your language decodes text (Python `str`),
  work with bytes instead.
- The exit status is part of the interface: `if printf 'ready\n' | mygrep ready`
  runs the `then` branch only when you exit 0.

### How to implement it

1. Take the pattern from the first argument after the program name
   ([process arguments](ref:program-args "List of arguments the program was invoked with")).
2. Read stdin by lines with a buffered reader
   ([buffered reading](ref:read-lines "Reader that hands out data in blocks or up to a delimiter")).
   Strip the trailing `\n` before comparing and remember that the last line may
   not have one.
3. To compare you may use your language's substring search (`bytes.Contains`,
   `in`, `std.mem.indexOf`). It is a fixed string, not a regular-expression
   engine; you will write your own engine in milestone 3.
4. Write output through a buffer and flush it before finishing; then exit with
   the right status ([ending the process](ref:process-exit "Ends the program with an exit status")).

Input/output fragments, without the stage logic:

```go
in := bufio.NewReader(os.Stdin)
out := bufio.NewWriter(os.Stdout)
line, err := in.ReadBytes('\n') // includes '\n', except for a final line without one
// ... err == io.EOF once there is no more data
out.Flush() // os.Exit does not run defers: flush before exiting
os.Exit(code)
```

```python
out = sys.stdout.buffer
for line in sys.stdin.buffer:  # bytes; ends with b"\n" except maybe the last
    ...
out.flush()
sys.exit(code)
```

```zig
var in_buf: [64 * 1024]u8 = undefined;
var stdin_reader = std.fs.File.stdin().readerStreaming(&in_buf);
const in = &stdin_reader.interface;
var line = std.Io.Writer.Allocating.init(allocator);
// for each line:
line.clearRetainingCapacity();
_ = try in.streamDelimiterEnding(&line.writer, '\n'); // copies up to '\n', excluding it
const had_newline = if (in.takeByte()) |_| true else |err| switch (err) {
    error.EndOfStream => false,
    else => return err,
};
// line.written() is the line; no newline and empty means end of input
```

### Try it locally

Save a scenario and pass it to the harness from the project root (in Go and
Zig, run the `build` command from `shipcode.yml` first):

```sh
cat > s1.sh <<'EOF'
printf 'sol\nluna\ngirasol\n' | mygrep sol
printf 'uno\ndos\n' | mygrep tres || echo "exit=$?"
EOF
sh harness/run.sh < s1.sh; echo "scenario: $?"
```

Expected: `sol`, `girasol`, `exit=1` and `scenario: 0`. Then run
`shipcode test` and, once it passes, `shipcode submit`.

### When a test fails

- **The last line is missing:** you dropped a final line without `\n`.
- **An extra empty line at the end:** you split on `\n` and kept the empty piece
  after the last newline.
- **No output although the status is right:** you did not flush stdout before
  exiting. In Go, `os.Exit` does not run `defer`s.
- **The scenario stops early:** you exited non-zero even though you printed
  lines.
- **Only the `é` test fails:** you are comparing decoded characters instead of
  bytes.

### Acceptance criteria

- `selects-matching-lines`: prints the stdin lines that contain the pattern.
- `substring-anywhere-in-line`: the match can be at the start, middle or end of
  the line.
- `keeps-order-and-duplicates`: keeps the order and repeats duplicated lines.
- `no-match-exits-1`: exits 0 when it selects lines; with none it prints nothing
  and exits 1.
- `case-sensitive-by-default`: case matters.
- `last-line-without-newline`: prints a final line that lacked `\n` with one.
- `empty-input`: `/dev/null` and empty input select nothing (status 1).
- `empty-pattern-selects-every-line`: `''` selects every line.
- `spaces-and-punctuation`: a pattern with spaces is a single argument.
- `bytes-beyond-ascii`: compares UTF-8 bytes as they are.
- `pipeline-of-two-filters`: works chained with another `mygrep`.
- `exit-status-drives-shell-logic`: the exit status drives a shell `if`.
