## What you have and what comes next

Your parser already recognizes literals and exact numbers. Now your value function learns another beginning: a double quote `"` opens a [string](https://www.rfc-editor.org/rfc/rfc8259#section-7 "RFC 8259, section 7: strings and escapes"). You will decode its content and, when printing, write it back with canonical escaping.

## JSON text and the resulting value

Do not confuse the text with the value. The text `"hello\nworld"` contains a backslash and the letter `n`; the value you build contains a real line feed. Your parser **decodes** escapes as it advances and keeps only the value. The canonical printer decides, at the end, how to write it again.

After consuming the opening quote, repeat:

1. if the input ended, the string has no closing quote;
2. if you see `"`, the string is over: consume it;
3. if you see a control character (U+0000 to U+001F), that is an error: inside a string they must be escaped;
4. if you see `\`, read an escape;
5. otherwise, append the character to the value and advance.

## Escapes

| Escape       | Value it produces                |
| ------------ | -------------------------------- |
| `\"`         | double quote                     |
| `\\`         | backslash                        |
| `\/`         | slash `/`                        |
| `\b`         | U+0008                           |
| `\f`         | U+000C                           |
| `\n`         | U+000A                           |
| `\r`         | U+000D                           |
| `\t`         | U+0009                           |
| `\u` + 4 hex | the character with that hex code |

Any other letter after `\` is an error, even if your language accepts it in its own strings: here you are reading JSON syntax, not your source file's syntax.

`\uXXXX` requires **exactly four hexadecimal digits**: `0` to `9`, `a` to `f` or `A` to `F`. Check the four characters yourself before converting them with [your language's hexadecimal conversion](ref:hex-conversion "Converts four already validated hex digits into a number"). Those functions are permissive: `int("+041", 16)` in Python and `Integer.parseInt("+041", 16)` in Java accept the sign, and `parseInt("00g1", 16)` in JavaScript stops at the `g` and quietly returns 0.

## Unicode and surrogate pairs

A `\uXXXX` escape can only write codes from U+0000 to U+FFFF. Characters beyond that, such as 🚀 (U+1F680), are written with **two** consecutive escapes that form a UTF-16 [surrogate pair](https://www.unicode.org/faq/utf_bom.html#utf16-2 "Unicode: how UTF-16 represents a character outside the basic plane with two units"): a high surrogate, D800 to DBFF, and a low one, DC00 to DFFF. `"🚀"` is 🚀. The character is computed as:

$$
\text{character} = \text{0x10000} + (\text{high} - \text{0xD800}) \times \text{0x400} + (\text{low} - \text{0xDC00})
$$

The project's rules:

- a high surrogate must be followed **immediately** by another `\u` escape holding a low surrogate; otherwise the error is `invalid surrogate pair`;
- a low surrogate that appears on its own is also `invalid surrogate pair`;
- if the second escape is malformed, for example `\u12`, the error is its own: `invalid unicode escape`.

In Python and Go you **must** combine the pair into a single character with [your language's operation](ref:code-point-text "Appends a code point to a string"): if you append the two halves separately, Python cannot encode the output as UTF-8 and Go turns them into U+FFFD. In Java and TypeScript strings already use UTF-16, so appending both halves works, but you still have to validate the pair.

## The canonical form of a string

The printer writes every string between double quotes and escapes **only** what is necessary:

| Character in the value                       | Written as                                                    |
| -------------------------------------------- | ------------------------------------------------------------- |
| double quote                                 | `\"`                                                          |
| backslash                                    | `\\`                                                          |
| U+0008, U+0009, U+000A, U+000C, U+000D       | `\b`, `\t`, `\n`, `\f`, `\r`                                  |
| another control from U+0000 to U+001F        | `\u00` and two lowercase hexadecimal digits, such as `\u001f` |
| anything else, including `/`, accents, emoji | the character itself, in UTF-8                                |

So the input `"Hola \/ ñ"` produces `"Hola / ñ"`, and `"\u001F"` produces `"\u001f"`.

## This stage's error messages

| Situation                                                     | Message                                        | Where it is detected                 |
| ------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------ |
| The input ends inside the string, also right after `\`        | `unterminated string`                          | at the opening quote                 |
| An unescaped control character U+0000 to U+001F               | `unescaped control character U+00XX in string` | at that character                    |
| `\` followed by a letter that is not an escape                | `invalid escape sequence`                      | at the backslash                     |
| `\u` without four hexadecimal digits, even if the input ends  | `invalid unicode escape`                       | at that escape's backslash           |
| A high surrogate without its low one, or a lone low surrogate | `invalid surrogate pair`                       | at the backslash of the first escape |

In `unescaped control character`, `U+00XX` uses the same rule as `<c>`: four uppercase hexadecimal digits, such as `U+0009`. Single quotes do not open a string: `'hola'` fails with `expected a value, found '''`.

## Build one piece at a time

1. Simple strings: opening quote, ordinary characters and closing quote.
2. The unterminated-string error and the unescaped-control error.
3. The eight short escapes.
4. `\uXXXX` with validation of its four digits.
5. Surrogate pairs.
6. The part of `canonical` that writes strings.

Do not try to solve everything in one change: each step has its own test.

## Common mistakes

- Keeping `\n` as two characters in the value.
- Writing `\/` in the output: the canonical form leaves `/` unescaped.
- Writing `\u001F` in uppercase: the output uses lowercase.
- Escaping non-ASCII characters as `ñ`: the output writes them as they are.
- Using the hexadecimal conversion without validating the four characters.

## How to test on your computer

Use `printf '%s'` so the shell does not interpret your backslashes. Replace `python3 main.py` with your track's `run` command:

```sh
printf '%s' '"Hola \/ ñ"' | python3 main.py
printf '%s' '"🚀"' | python3 main.py
printf '%s' '"\x41"' | python3 main.py; echo "exit=$?"
```

The expected outputs are `"Hola / ñ"`, `"🚀"`, and the error `invalid escape sequence` with `exit=1`. Then run `shipcode test`.

## How to debug it

Use very short strings. When testing Unicode, temporarily write the codes in hexadecimal to stderr; it is usually clearer than looking at the rendered character.

- **`surrogate-pairs` produces strange characters or an encoding error**: you are appending the two halves separately.
- **`signed-unicode` or `non-hex-unicode` pass as valid**: you trust the hexadecimal conversion without validating.
- **`control-characters` fails**: check the letter case and the short `\n` form.

## Acceptance criteria

- `""` produces `""`.
- Direct UTF-8 characters, such as `ñ` and `🚀`, are copied without escaping.
- The eight short escapes are decoded, and the output writes `/` unescaped.
- `\uXXXX` is decoded into the character it stands for.
- Control characters are re-escaped in canonical form: `\u0000`, `\u001f` and `\n`.
- Surrogate pairs are combined into one character, in lowercase or uppercase.
- A string without a closing quote fails with `unterminated string`.
- An unescaped tab fails with `unescaped control character U+0009 in string`.
- `\x` fails with `invalid escape sequence`.
- `\u00g1` fails with `invalid unicode escape`.
- `\u+041` fails with `invalid unicode escape`.
- A high surrogate without its pair fails with `invalid surrogate pair`.
- A lone low surrogate fails with `invalid surrogate pair`.
- `'hola'` fails with `expected a value, found '''`.

In every error stdout stays empty and the exit code is 1. The earlier stages' tests must keep passing.
