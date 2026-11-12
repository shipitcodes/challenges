## What you have and what comes next

Your parser already covers the whole grammar and writes any document in canonical form. You will not rewrite it. In this stage you turn it into a tool people can trust: every error will say **on which line and column** it happened, and two limits will keep hostile input from bringing it down.

## The final error format

From this stage on, every error is written to stderr as a single line:

```text
error: line <L>, column <C>: <message>
```

The message is exactly the one you defined in each stage; now the position comes before it. The only exception is the size limit, which has no position: `error: input exceeds 65536 bytes`. stdout stays empty and the exit code is still 1.

This stage's tests check the whole line, including its final newline. Earlier stages check only the end of the line, so they keep passing.

## Where each error happens

The **position** of an error is the index, counted in characters (code points), of the character where you detect it. If the input ended, the position is the length of the text: right after the last character. These are the rules you have been using:

| Message                                        | Position                                        |
| ---------------------------------------------- | ----------------------------------------------- |
| `expected a value, found <c>`                  | the character found, or the end of the input    |
| `invalid literal`                              | the first letter of the word                    |
| `expected end of input, found <c>`             | the first leftover character                    |
| `expected a digit, found <c>`                  | where the digit should be                       |
| `leading zeros are not allowed`                | the number's first character, including the `-` |
| `exponent out of range`                        | the number's first character, including the `-` |
| `unterminated string`                          | the string's opening quote                      |
| `unescaped control character U+00XX in string` | the control character                           |
| `invalid escape sequence`                      | the backslash                                   |
| `invalid unicode escape`                       | that escape's backslash                         |
| `invalid surrogate pair`                       | the backslash of the pair's first escape        |
| `expected ',' or ']', found <c>`               | the character found, or the end of the input    |
| `expected a string key, found <c>`             | the character found, or the end of the input    |
| `expected ':', found <c>`                      | the character found, or the end of the input    |
| `expected ',' or '}', found <c>`               | the character found, or the end of the input    |
| `nesting depth exceeds 100`                    | the `[` or `{` that would open level 101        |

In `<c>`, a character beyond the basic plane, such as `🚀`, is written whole. In TypeScript and Java, if you work with UTF-16 units instead of code points, you would take only half of the character.

## From position to line and column

The cursor knows an index; a person needs a line and a column. Both start at 1:

- **line**: 1 plus the number of line feeds (U+000A) before the position;
- **column**: 1 plus the number of characters between the last line feed before the position, or the start of the text, and the position.

Only U+000A starts a new line. The carriage return U+000D counts as just another character, so in a file with CRLF line breaks each line is counted once. Columns count code points: `ñ` and `🚀` take one column each, even though they use 2 and 4 bytes.

```text
{
  "name": "Ana",
  "age" 30
}
```

Here the `:` after `"age"` is missing. The `3` is on line 3, column 9, so the error is `error: line 3, column 9: expected ':', found '3'`.

If the document ends with a line break and something is missing, the end of the input is at the **start of the next line**: `[1,` followed by a line feed produces `error: line 2, column 1: expected a value, found end of input`.

## Limits against hostile input

The specification allows a parser to [set limits](https://www.rfc-editor.org/rfc/rfc8259#section-9 "RFC 8259, section 9: a parser may limit size, depth and the range of numbers"). This project uses two, in addition to the exponent limit you already have:

**Size.** If stdin has **more than 65536 bytes**, write `error: input exceeds 65536 bytes` and exit with code 1 without parsing. Count **bytes**, not characters: an `é` takes 2 bytes. Do the check where the starter reads the input, with the bytes it already read and before decoding them. Exactly 65536 bytes are accepted.

**Depth.** Every open array or object increases the depth by 1; the root container has depth 1. Up to 100 levels are allowed. If a `[` or a `{` would open level 101, the error is `nesting depth exceeds 100` at that character. Depth is the **current** nesting: when a container closes, it goes back down. An array with two children 99 levels deep each has depth 100 and is valid.

The depth limit protects the stack: each level is a pending recursive call, and thousands of `[` could cause a stack overflow instead of a controlled error.

## Build one piece at a time

1. Store in your error type the position where it was detected, if you do not already.
2. Write a function that turns a position into a line and a column.
3. Change the place where the error is printed so that it uses the final format.
4. Pass the current depth to your array and object functions and check the limit when opening each one.
5. Check the size of stdin's bytes before decoding.

## How to test on your computer

Replace `python3 main.py` with your track's `run` command:

```sh
printf '{\n  "name": "Ana",\n  "age" 30\n}\n' | python3 main.py
printf '%s' '["ñ🚀" x]' | python3 main.py
printf '%101s' '' | tr ' ' '[' | python3 main.py
head -c 65537 /dev/zero | tr '\0' ' ' | python3 main.py; echo "exit=$?"
```

You should see line 3 and column 9; column 7; `nesting depth exceeds 100` at column 101; and `input exceeds 65536 bytes` with `exit=1`.

`shipcode test` now runs the tests of every stage together: it is your complete regression suite.

## How to debug it

- **The column is off by one**: check whether you count from 0 or from 1, and whether the line feed belongs to the previous line.
- **`code-point-columns` reports 8 or 11**: you are counting UTF-16 units (8) or bytes (11), not code points.
- **`crlf-lines` reports line 5**: you treat the carriage return as another line break.
- **`depth-is-current-nesting` fails**: you count how many brackets you opened in total, not how many are still open.
- **`size-over-limit` passes as valid**: you count characters instead of bytes.
- **Python shows `RecursionError`**: your depth limit is not checked before the recursive call.

## Acceptance criteria

- An error on the first line reports the right column.
- An error in a multi-line document reports line and column.
- End of input after a final line break is placed on the next line, column 1.
- CRLF line breaks count as one line.
- Columns count Unicode characters, not bytes or UTF-16 units.
- An unexpected character beyond the basic plane is shown whole.
- An invalid literal points at its first letter.
- An invalid number points at its first character.
- An unterminated string points at its opening quote.
- An invalid escape points at its backslash.
- An unescaped line break inside a string is reported on its own line.
- An invalid surrogate pair points at its first escape.
- 100 nesting levels are accepted.
- Level 101 is rejected, counting arrays and objects.
- Depth measures the current nesting, not the total of brackets.
- An input of exactly 65536 bytes is accepted.
- An input of more than 65536 bytes is rejected even when it has fewer characters.
- A complete multi-line document is written in canonical form.

When everything is green, you have a JSON parser built from scratch, with its canonical printer, useful errors and limits. Run `shipcode submit` to record it.
