## The project contract

Your program must read **one JSON document from standard input**. If it is valid, write that same value to standard output serialized as compact JSON and exit with code 0. If it is not valid, write nothing to stdout, explain the error on stderr and exit with a code other than 0.

The tester runs, from the project root, the commands you declare in `shipcode.yml`:

```yaml
challenge: json-parser
build: your-build-command # optional
run: your-run-command
```

Do not use your standard library's JSON parser, nor an equivalent dependency. You may use its data types and a serializer at the end: what you are building is the lexical and syntactic analysis.

## Your goal

Recognize strings delimited by double quotes. The result must hold the decoded characters, not the text of their escapes.

## Two kinds of character

A regular character is copied unless it is a quote, a backslash or a U+0000–U+001F control. A backslash opens an escape: JSON's eight short escapes, or `\u` followed by exactly four hexadecimal digits.

Unicode adds a design decision. If your language represents text as code points, combine surrogate pairs correctly; if it uses UTF-16, make sure you do not accept a lone surrogate. A malformed escape must never turn silently into text.

## Acceptance criteria

- Accepts empty strings and direct Unicode characters.
- Decodes quotes, slashes, escaped controls and `\uXXXX`.
- Rejects unescaped line breaks, unknown escapes and unterminated strings.
- Serializes back a valid JSON string.

Run `shipcode test --stage 03-cadenas`.
