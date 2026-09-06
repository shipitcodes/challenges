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

Build the cursor that will walk the whole input and recognize the literals `null`, `true` and `false`. This stage looks small on purpose: here you decide how to represent position, end of input and errors, before numbers or recursive structures are in the mix.

## Mental model

A parser does not ask whether the input _contains_ a word. It consumes characters from a position and only succeeds if it recognizes the complete token. After the value there may be whitespace, but no other character.

Keep two responsibilities apart: skipping JSON whitespace (only space, tab, carriage return and line feed) and consuming an exact token. That boundary will save you from bugs once arrays and objects arrive.

## Acceptance criteria

- The three literals are accepted and written in their canonical form.
- The whitespace allowed before and after the document is ignored.
- Uppercase, incomplete literals and leftover content fail.
- A failure exits with a code other than 0 and does not pollute stdout.

## Before you run it

Try inputs like `true`, `nul` and `false!` by hand. Once the behavior is stable, run `shipcode test --stage 01-valores`.
