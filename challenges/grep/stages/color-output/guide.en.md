## Colored output

`mygrep` already searches files, trees and streams with your own engine. To
finish, you add what shows most in a terminal: highlighting matches with color,
using the same sequences as GNU grep, and knowing when **not** to use it.

### Mental model: control bytes inside the output

Color in a terminal is ordinary bytes the terminal interprets: an **SGR
sequence** starts with the ESC byte (27, `\033` in octal), then `[`, some
numbers and `m`. `ESC[01;31m` turns on bold red and `ESC[m` returns to normal.
GNU grep adds `ESC[K` (erase to end of line) after each one, so that a
background color does not spill over
([console codes](https://man7.org/linux/man-pages/man4/console_codes.4.html "Terminal control sequences: SGR for attributes and color, EL to erase the line")).

When stdout is not a terminal (a file, a pipe), those bytes get in the way:
`--color=auto` colors only when stdout is a terminal
([isatty](https://man7.org/linux/man-pages/man3/isatty.3.html "Tells whether a file descriptor is a terminal")).
In the tests stdout is never a terminal.

### This stage's contract

- **`--color=always`:** colors. **`--color=never`:** does not.
  **`--color=auto`** and bare **`--color`**: color only if stdout is a terminal.
  **Without the option:** no color. `--colour` is a synonym. Any other value is
  a usage error (status 2).
- **Exact sequences** (ESC is byte 27):

| Element       | Before            | After        |
| ------------- | ----------------- | ------------ |
| match         | `ESC[01;31mESC[K` | `ESC[mESC[K` |
| file name     | `ESC[35mESC[K`    | `ESC[mESC[K` |
| line number   | `ESC[32mESC[K`    | `ESC[mESC[K` |
| `:` separator | `ESC[36mESC[K`    | `ESC[mESC[K` |

- **What gets highlighted** in each printed line: walk the line left to right.
  From the current position, find the match that starts **leftmost**; among
  those starting there, the **longest**. If it is empty, nothing is highlighted
  and you advance one byte; otherwise it is highlighted and you continue right
  after it. Matches do not overlap.
- **Anchors:** `^` only matches at position 0 of the line and `$` only at its
  end, even as the search moves on: `^a` on `aaa` highlights a single `a`.
- **Several `-e`:** matches of any pattern are highlighted, with the same rule.
- **`-i`:** the original text is highlighted, with its case.
- **`-v`:** printed lines carry no highlight (they have no matches), but name,
  number and separators are still colored.
- **`-c` and `-l`:** the name and separator are colored; the count is not.
  Without a name, the `-c` line is just the number.
- **No color** on stderr: error messages and the binary notice stay the same.

In the scenarios, output goes through `tr '\033' '~'` so that ESC shows as `~`.
A `hola mundo` line with `mundo` highlighted looks like this:

```text
hola ~[01;31m~[Kmundo~[m~[K
```

### Examples

```sh
printf 'uno\nTODO aqui\n' > a.txt
printf 'TODO\n' > b.txt
mygrep --color=always -n TODO a.txt b.txt | tr '\033' '~'
```

```text
~[35m~[Ka.txt~[m~[K~[36m~[K:~[m~[K~[32m~[K2~[m~[K~[36m~[K:~[m~[K~[01;31m~[KTODO~[m~[K aqui
~[35m~[Kb.txt~[m~[K~[36m~[K:~[m~[K~[32m~[K1~[m~[K~[36m~[K:~[m~[K~[01;31m~[KTODO~[m~[K
```

The longest match among those starting leftmost, and empty ones left plain:

```sh
printf 'abcd\n' | mygrep -E --color=always 'a|ab' | tr '\033' '~'
printf 'abxxc\n' | mygrep --color=always 'x*' | tr '\033' '~'
```

```text
~[01;31m~[Kab~[m~[Kcd
ab~[01;31m~[Kxx~[m~[Kc
```

### How to implement it

1. Add `--color` to your long-option parsing and decide once whether there is
   color: `always`, or `auto` with stdout on a terminal
   ([is it a terminal?](ref:is-terminal "How to tell whether stdout is a terminal in your language")).
2. Write a "search from position `p`" function that returns the start and end
   of the leftmost-longest match. With your sets of positions, the longest end is
   the set's **maximum**; the first start position with a non-empty set is the
   leftmost.
3. Build the highlighted line with the loop described in the contract and reuse
   the prefix functions to color name, number and separator.
4. Without color, everything must stay byte for byte as in earlier stages.

### Try it locally

In a terminal, try real color:

```sh
printf 'hola mundo\n' | ./.shipcode/mygrep --color=always mundo
```

(in Python: `python3 main.py --color=always mundo`). And with the harness:

```sh
cat > s13.sh <<'EOF'
printf 'aaaa a\n' | mygrep --color=always aa | tr '\033' '~'
printf 'hola\n' | mygrep --color=auto hola | tr '\033' '~'
EOF
sh harness/run.sh < s13.sh
```

Expected: `~[01;31m~[Kaa~[m~[K~[01;31m~[Kaa~[m~[K a` and `hola`.

### When a test fails

- **`~[K` is missing:** GNU grep writes `ESC[K` after every sequence.
- **`a|ab` highlights only `a`:** you take the first alternative that matches;
  use the longest.
- **`^a` highlights all three `a`s:** the anchor looks at the position in the
  line, not where the search resumes.
- **Empty `~[01;31m~[K~[m~[K` pairs appear with `x*`:** do not highlight empty
  matches.
- **`auto` colors in the test:** stdout is not a terminal in the sandbox; check
  your detection.
- **`-v` highlights something** or **`-c` colors the number:** check the table
  of what is colored in each mode.

### Acceptance criteria

- `color-always-highlights-match`: `--color=always` highlights with the exact
  sequences.
- `every-match-in-line`: highlights every match in the line.
- `filename-and-line-number-colors`: colors the name, line number and
  separators.
- `never-and-auto-print-plain-text`: `never`, `auto` without a terminal, bare
  `--color` and the default do not color.
- `ignore-case-keeps-original-text`: with `-i` it highlights the original text.
- `inverted-lines-are-not-highlighted`: with `-v` the lines carry no highlight.
- `count-and-list-colors`: `-c` and `-l` color the name and separator.
- `anchored-pattern-highlights-once`: `^a` and `a$` highlight only once.
- `empty-matches-are-not-highlighted`: empty matches are not highlighted.
- `leftmost-longest-highlight`: highlights the leftmost-longest match.
- `non-overlapping-matches`: highlighted matches do not overlap.
- `multiple-patterns-highlight`: highlights matches from several `-e`.
- `invalid-color-value`: an unknown `--color` value is a usage error.
- `color-in-pipelines`: colored output is still text in a pipeline; `auto` does
  not color.
