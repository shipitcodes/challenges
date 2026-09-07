## Tokenizer

Split parentheses, symbols, numbers, strings, and comments without losing escapes. This stage adds one observable capability to the project; keep every operation from earlier stages working.

### Model and contract

The executable reads a Lisp expression or program from stdin and returns a canonical value representation. For these tests, a JSON request selects reader and evaluator operations.

Representative input:

```json
{ "op": "tokenize", "source": "(list 12 \"a b\") ; fin" }
```

Exact output:

```json
{ "tokens": ["(", "list", "12", "\"a b\"", ")"] }
```

The output ends with a newline. For an invalid request, leave stdout empty, write a diagnostic containing `error` to stderr, and exit with a non-zero status.

### How to approach it

Keep input parsing, core logic, and output serialization separate. First write down the invariants behind “tokenizer”, walk through the example by hand, and exercise boundaries before optimizing. Do not replace the mechanism taught by this stage with a library function that solves it completely.

Pay particular attention to empty inputs, index or length boundaries, and malformed data. The result must be deterministic: preserve the ordering required by the request and emit compact JSON.

### Acceptance criteria

- The representative input produces exactly the output shown.
- Invalid input follows the stderr and exit-status contract.
- Capabilities from earlier stages keep working.
