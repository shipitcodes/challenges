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

Add numbers following the JSON grammar: optional sign, integer part, optional fraction and optional exponent. Convert the lexeme to your language's numeric type only after you have validated its shape.

## The edges matter

JSON does not allow `+1`, `.5`, `01`, `1.`, `NaN` or `Infinity`. The leading zero is a special case: either the integer is exactly zero, or it starts between 1 and 9 and continues with digits.

Make each part advance the cursor only once it has recognized what it requires. If a period shows up, there must be at least one digit after it; if `e` or `E` shows up, the exponent needs digits too, even when it carries a sign.

## Acceptance criteria

- Accepts negative integers, fractions and exponents.
- Rejects leading zeros and incomplete parts.
- Consumes the whole number and leaves the cursor right after it.
- Keeps a reasonable numeric result for the type you chose.

Run `shipcode test --stage 02-numeros` once your edge cases already fail in a controlled way.
