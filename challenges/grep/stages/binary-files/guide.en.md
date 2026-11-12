## Binary files

`mygrep -r` already walks whole trees, and a real tree holds images, compiled
binaries and databases. Printing their "lines" would fill the terminal with
garbage. Like GNU grep, `mygrep` detects binary files and prints a notice
instead of their lines.

### Mental model: decide before printing

A text file almost never contains byte 0 (NUL); a binary almost always has one
near the beginning. The rule only looks at a **fixed-size prefix**, so the
decision is made before printing anything and without reading the whole file:

```mermaid
---
title: Binary decision per input
---
flowchart LR
  open[Open the input] --> peek[Look at the first 8192 bytes without consuming them]
  peek --> nul{Is there a byte 0?}
  nul -- no --> text[Text: everything as before]
  nul -- yes --> bin[Binary: lines hidden]
  bin --> sel{First selected line?}
  sel -- yes --> notice[Notice on stderr and stop reading]
  sel -- no --> nothing[Nothing]
```

GNU grep looks at a larger window that depends on its implementation, and it
also reacts to NULs found later; since version 3.5 its notice goes to stderr.
`mygrep` fixes the window at 8192 bytes so the result is always the same.

### Bytes, escapes and notation

In the scenarios, `printf 'x\000TODO\n'` creates a seven-byte file: `x`, byte 0,
`T`, `O`, `D`, `O` and the newline. `\000` is `printf`'s octal notation; the file
contains byte 0, not a backslash and zeros. In the tests' JSON you will see
`\\000`, because there the backslash is escaped as well.

### This stage's contract

- **Binary input:** one where a byte 0 appears among its first 8192 bytes (the
  bytes at positions 0 to 8191), or anywhere in it if it is shorter. It applies
  to files, to files found with `-r` and to stdin.
- **Normal mode** (no `-c`, `-l` or `-q`): the lines of a binary input are never
  printed. At the first selected line, write exactly
  `mygrep: NAME: binary file matches` to stderr and stop reading that input. If
  no line is selected, there is no notice.
- **The notice is not an error:** the line counts as selected (status 0 if there
  are no errors), and `-s` does not hide it.
- **`-c`, `-l` and `-q`** work as with text: NUL is just another byte and lines
  are still split on `\n`.
- **`-v`** uses the same notice: if some line does not match, it is reported.
- **A NUL after byte 8191** does not make the input binary: it is text and its
  lines print as usual.

### Examples

```sh
printf 'TODO texto\n' > a.txt
printf '\000\001TODO\n' > b.bin
printf 'TODO otro\n' > c.txt
mygrep -n TODO a.txt b.bin c.txt 2>err.txt
cat err.txt
```

```text
a.txt:1:TODO texto
c.txt:1:TODO otro
mygrep: b.bin: binary file matches
```

The NUL comes after a matching line, but inside the window: no line is printed.

```sh
printf 'TODO primero\n\000\nTODO despues\n' > mixto.dat
mygrep TODO mixto.dat 2>err.txt
cat err.txt
```

```text
mygrep: mixto.dat: binary file matches
```

The window's edge: 1023 `relleno` lines take 8184 bytes, so the NUL in
`dentro.log` lands at position 8191 and the one in `fuera.log` at 8192.

```sh
yes 'relleno' | head -n 1023 > dentro.log
printf 'abcdefg\000\nTODO\n' >> dentro.log
yes 'relleno' | head -n 1023 > fuera.log
printf 'abcdefgh\000\nTODO\n' >> fuera.log
mygrep TODO dentro.log fuera.log 2>err.txt
cat err.txt
```

```text
fuera.log:TODO
mygrep: dentro.log: binary file matches
```

### How to implement it

1. Before reading lines, get up to 8192 bytes of the input **without losing
   them**: those same bytes are the beginning of the first line.
   - Go: create the `bufio.Reader` with a larger buffer (for example 64 KiB) and
     use `Peek(8192)`; with short inputs it returns fewer bytes together with
     `io.EOF`.
   - Python: `head = f.read(8192)` reads up to 8192 bytes or to the end; then
     process `head` and continue with the rest, joining the line split at the
     edge. Do not use `peek()`: with pipes it may return fewer bytes than are
     available.
   - Zig: with a 64 KiB read buffer, `peek(8192)` returns `error.EndOfStream` if
     the input is shorter; in that case `buffered()` holds everything there was.
2. Store "is binary" for that input and check it only in normal mode.
3. Write the notice as its own message (not as a file error), so that `-s` does
   not hide it and it does not change the status.

### Try it locally

```sh
cat > s11.sh <<'EOF'
printf 'a\000b\n' | mygrep a 2>err.txt
cat err.txt
printf 'a\000\nTODO\nTODO\n' | mygrep -c TODO
EOF
sh harness/run.sh < s11.sh
```

Expected: `mygrep: (standard input): binary file matches` and `2`.

### When a test fails

- **`TODO primero` is printed before the notice:** you decide line by line; the
  decision is made from the first 8192 bytes before printing.
- **`fuera.log` is reported too:** your window is larger or you inspect the whole
  file; it is exactly bytes 0 to 8191.
- **The notice goes to stdout** or has another text: it goes to stderr and its
  text is fixed.
- **`-c` gives 0 or `-l` does not list the binary:** those modes do not change
  for binaries.
- **The status is 2:** the notice is not an error.
- **The first line of a large text file is missing:** you lost the bytes you
  inspected; they must remain available to the line reader.

### Acceptance criteria

- `binary-match-message`: file with NUL and a match: no lines, exact stderr
  notice and status 0.
- `binary-without-match`: binary without matches: no notice and status 1.
- `text-and-binary-files`: text files print their lines; the binary one only
  reports.
- `nul-after-matching-line`: a later NUL inside the window also counts.
- `window-is-first-8192-bytes`: NUL at position 8191 yes, at 8192 no.
- `count-and-list-ignore-binary-mode`: `-c` and `-l` work the same on binaries.
- `quiet-binary`: `-q` on a binary prints no notice.
- `binary-stdin`: binary stdin is reported as `(standard input)`.
- `inverted-binary`: `-v` also uses the notice.
- `silent-keeps-binary-message`: `-s` does not hide the notice.
- `binary-in-recursive-search`: `-r` prints text files and reports each binary.
