## Your starting point

This is the first practical stage. When you finish it you will have the skeleton that holds up the whole parser: a cursor that walks the input, whitespace handling, the three literals `null`, `true` and `false`, and errors with exact messages.

## The input and output contract

Your program receives **one complete JSON document on stdin**, in UTF-8. It receives no arguments and no files.

- **Valid document**: write its canonical form to stdout, followed by a newline (`\n`), and exit with code 0. In this stage the canonical form of a literal is the literal itself: the input `true` produces exactly `true` and a newline.
- **Invalid document**: write nothing to stdout, write one line to stderr in the format `error: <message>`, and exit with code 1.

| stdin                | stdout | stderr                                        | code |
| -------------------- | ------ | --------------------------------------------- | ---- |
| `null`               | `null` |                                               | 0    |
| space, `true`, space | `true` |                                               | 0    |
| `nul`                |        | `error: invalid literal`                      | 1    |
| `null true`          |        | `error: expected end of input, found 't'`     | 1    |
| (empty)              |        | `error: expected a value, found end of input` | 1    |

This stage's tests check the whole stdout, the exit code, and that stderr contains the message with its final newline. In the last stage you add the position (`error: line 1, column 1: invalid literal`); since the message stays at the end of the line, these tests keep passing.

## Your starter

Your language's template already handles input and output:

1. it reads every byte of stdin and decodes it as UTF-8;
2. it calls `parse`, which must turn the text into your own values;
3. it calls `canonical`, which must write one value in canonical form;
4. it prints the result with a newline, or catches the project's error and writes `error: <message>` to stderr with exit code 1.

`parse` and `canonical` do nothing yet: they throw an `implementa ...` error. That is why **every test fails at first, on purpose**. The template's README explains its files.

| Track      | Main file       | build (once)                                                                      | run                             |
| ---------- | --------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| TypeScript | `src/index.ts`  | (none)                                                                            | `bun src/index.ts`              |
| Python     | `main.py`       | (none)                                                                            | `python3 main.py`               |
| Go         | `main.go`       | `go build -o .shipcode/json-parser .`                                             | `./.shipcode/json-parser`       |
| Java       | `src/Main.java` | `mkdir -p .shipcode/build && javac -encoding UTF-8 -d .shipcode/build src/*.java` | `java -cp .shipcode/build Main` |

Shipcode runs those same commands, declared in `shipcode.yml`, from the project root.

## Mental model: a cursor over characters

A parser does not ask whether the input _contains_ a word. It consumes characters from a position and only succeeds when it recognizes the complete token.

Store the text and a **cursor**: the number of the character you are reading. It pays to work on a list of [code points](ref:code-points "How to get the Unicode characters of a string in your language")—Unicode characters—rather than bytes or UTF-16 units. That way every character takes exactly one position, and the column you compute at the end comes for free:

- Python: a `str` is already indexed by code points.
- Go: convert with `[]rune(text)`.
- Java: use `text.codePoints().toArray()`.
- TypeScript: use `Array.from(text)`.

## New words in this stage

- **Literal**: a value written exactly as the language defines it. JSON's literals are `null`, `true` and `false`.
- **Cursor**: the index of the current character. When it equals the length of the text, you have reached the end.
- **Consume**: check one or more characters and move the cursor past them.
- **Token**: a recognizable unit of text, such as `true` or `[`.

## This stage's rules

**Whitespace.** JSON allows only four [whitespace](https://www.rfc-editor.org/rfc/rfc8259#section-2 "RFC 8259, section 2: whitespace allowed between tokens") characters: space (U+0020), tab (U+0009), line feed (U+000A) and carriage return (U+000D). They may appear before and after the root value. Any other invisible character, such as the form feed U+000C, is not whitespace.

**Literals.** If the current character is `t`, `f` or `n`, the word that starts there must be exactly `true`, `false` or `null`, depending on that letter. If it is not, the error is `invalid literal`, detected at the word's **first letter**. Case matters: `True` does not start with `t`, so its error is a different one (see the table).

**End of document.** After the value, skip whitespace. If a character still remains, the document has leftover content.

## This stage's error messages

| Situation                                  | Message                                | Where it is detected            |
| ------------------------------------------ | -------------------------------------- | ------------------------------- |
| A value was expected and the input ended   | `expected a value, found end of input` | at the end of the input         |
| A value was expected and another character | `expected a value, found <c>`          | at that character               |
| The word is not `true`, `false` or `null`  | `invalid literal`                      | at its first letter             |
| Characters remain after the root value     | `expected end of input, found <c>`     | at the first leftover character |

`<c>` describes what you found, always with the same rule:

- a control character, U+0000 to U+001F, is written as `U+` and four uppercase hexadecimal digits: `U+000C`;
- any other character is written whole between single quotes, without escaping: `'T'`, `'x'`, `'é'`.

Keep the position where you detect every error from now on. You will use it in the last stage to compute line and column.

## Build one piece at a time

1. Turn the text into a list of characters and create a cursor starting at 0.
2. Add an operation that looks at the current character without advancing and answers “end of input” safely.
3. Add another one that skips only JSON's four whitespace characters.
4. Recognize `null`: compare the whole word from the cursor and advance only when it matches.
5. Repeat the idea for `true` and `false`.
6. After the value, skip whitespace and require the end of the text.
7. Throw your errors with the starter's error type so they reach stderr with exit code 1.
8. Write the part of `canonical` that prints the three literals.

## Trace the cursor on paper

For `true` (space, `true`, space):

- start at 0;
- skip one space and stop at 1;
- recognize `true` and stop at 5;
- skip the final space and stop at 6, exactly at the end: success.

Do the same with `truex`. The cursor stops at 4, in front of `x`. There is no whitespace to skip and you are not at the end, so the error is `expected end of input, found 'x'`.

## Common mistakes

- Searching with “the text contains `true`”. That would accept `xtrue`.
- Using `strip()`, `trim()`, `TrimSpace` or `isspace()`: they remove more than JSON's four characters, including U+000C.
- Accepting `True` or `NULL`. JSON is case-sensitive.
- Moving the cursor before you know the literal is complete.
- Printing the error message to stdout, or printing anything to stdout before failing.

## How to test on your computer

From the project root, after the `build` step if your language has one, send an input with `printf` and check the exit code. Example with Python; replace `python3 main.py` with your track's `run` command:

```sh
printf ' true ' | python3 main.py; echo "exit=$?"
printf 'truex' | python3 main.py; echo "exit=$?"
printf '\fnull' | python3 main.py; echo "exit=$?"
printf '' | python3 main.py; echo "exit=$?"
```

When everything behaves like the tables, run `shipcode test`.

## How to debug it

- **stdout does not match** even though the value is right: check that you print exactly one newline at the end and nothing else.
- **`form-feed-is-not-whitespace` fails**: you are skipping more than JSON's four whitespace characters.
- **The message almost matches**: compare letter by letter, including the single quotes around the character.
- While developing, write the cursor and the current character to stderr; remove those messages before you submit.

## Acceptance criteria

- `null` produces `null`.
- `true` produces `true`.
- `false` followed by a newline produces `false`.
- JSON's four whitespace characters around the value are ignored.
- An empty document fails with `expected a value, found end of input`.
- A document with only whitespace fails with the same message.
- `nul` fails with `invalid literal`.
- `True` fails with `expected a value, found 'T'`.
- `null true` fails with `expected end of input, found 't'`.
- `truex` fails with `expected end of input, found 'x'`.
- A form feed before `null` fails with `expected a value, found U+000C`.

In every error stdout stays empty and the exit code is 1.
