## A command session for your search engine

In this project you build a complete vector search engine: a store of vectors with metadata, exact neighbour search, and an HNSW index that finds neighbours without scanning the whole store. Everything sits behind one interface: your program reads a **command session** from standard input and answers each command on standard output.

In this first stage you define that interface and the store: insert, replace, read, and delete vectors with a fixed dimension.

### Your program's contract

- Your program receives the whole session on **stdin** in [JSON Lines](https://jsonlines.org/ "One JSON document per line, separated by newlines") format: every non-empty line is a JSON object with an `op` field naming the command.
- It processes the commands **in order** and writes one answer per command to **stdout**, in the same order. Almost every answer is a single line; in a later stage the `graph` command writes several.
- Empty lines or lines with only spaces are ignored and produce no output.
- A failing command answers `error <message>` on stdout, **does not change the state**, and the session continues with the next line.
- When the input ends, the program exits with code **0**. stderr is free for your diagnostics; the tests do not read it.
- The state exists only in memory during that process. Every test starts a new process with an empty store.
- Output uses ASCII, one space between fields, `\n` after every line, and nothing else. Tests compare exact bytes.

### Run the starter

Your language's starter already reads stdin, skips empty lines, and calls an `execute(line)` function that does nothing yet. That is where your work begins. From the project root:

```sh
printf '%s\n' '{"op":"upsert","id":"a","vector":[1,2,3]}' '{"op":"get","id":"a"}' > session.jsonl
python3 main.py < session.jsonl                               # Python
node src/index.ts < session.jsonl                             # TypeScript
go build -o .shipcode/app . && ./.shipcode/app < session.jsonl  # Go
```

At first you will see `error: implementa los comandos de la etapa actual…` on stderr and exit code 1: the starter fails on purpose, so the tests fail. Once you implement the stage, the same session must print:

```text
inserted a
vector a 1 2 3
```

Then use `shipcode test` to run the tests in the cloud and `shipcode submit` when they pass. Every run also repeats the tests of earlier stages.

Use only your language's standard library: its [JSON parser](ref:json-parse "Turns the text of a JSON line into language values") handles the input envelope, which is not the goal of the project. Do not use vector or search libraries.

### Integer vectors

Each vector has 1 to 64 components and each component is an **integer between -1000 and 1000**. Real engines also store quantized vectors (for example in 8 or 16 bits) to save memory; here the choice has one more advantage: sums and products of small integers are exact in every language, so your program and the tests compute exactly the same numbers.

Any JSON number whose value is an integer is accepted: `2.0` and `1e2` mean 2 and 100, and `get` prints them as integers (`2`, `100`). `1.5`, `1001`, `"1"`, `true`, the empty array, and arrays with more than 64 components are rejected.

### Commands in this stage

| Command  | Fields (in validation order)        | Answer                                                             |
| -------- | ----------------------------------- | ------------------------------------------------------------------ |
| `upsert` | `id`, `vector`, optional `metadata` | `inserted <id>` for a new id, `updated <id>` if it already existed |
| `get`    | `id`                                | `vector <id> <c1> <c2> …`                                          |
| `delete` | `id`                                | `deleted <id>`                                                     |
| `stats`  | —                                   | `stats vectors=<n> dimension=<d>`                                  |

- **id**: text of 1 to 64 characters taken from `A-Z`, `a-z`, `0-9`, `_`, `.`, and `-`.
- **metadata**: an object whose values are all strings, for example `{"kind":"doc"}`. When it is missing, the vector has no metadata. An `upsert` replaces the vector **and** the whole metadata. Metadata is never printed; you will filter on it in stage 4.
- **dimension**: fixed by the first accepted vector and never changes, even if you later delete every vector. Until it exists, `stats` prints `dimension=none`. A rejected vector does not fix the dimension.
- Fields not listed in the table are ignored.

### Errors and their order

For each line, check in this order and answer the first error:

1. The line is not a JSON object (invalid text, an array, a number…): `error invalid json`.
2. `op` is missing, not a string, or not a known command: `error unknown op`.
3. The fields, in table order. The first one that is missing or invalid produces `error invalid <field>` with the exact field name: `error invalid id`, `error invalid vector`, `error invalid metadata`.
4. The state rules: `error dimension mismatch: expected <d>, got <n>` when the length does not match the fixed dimension, and `error not found <id>` when `get` or `delete` receive an id that does not exist.

An example with several cases:

```text
not json
{"op":"fly"}
{"op":"upsert","id":"a","vector":[1,2],"metadata":{"n":1}}
{"op":"upsert","id":"a","vector":[1,2]}
{"op":"upsert","id":"b","vector":[1,2,3]}
{"op":"delete","id":"ghost"}
{"op":"stats"}
```

```text
error invalid json
error unknown op
error invalid metadata
inserted a
error dimension mismatch: expected 2, got 3
error not found ghost
stats vectors=1 dimension=2
```

### How to organize it

- Keep a map from id to record (vector and metadata) and a dimension variable that starts empty.
- Separate validation from the operation. Small helpers such as "read an integer in a range" or "read a vector" will serve every later stage.
- Represent a command error with its own type or exception and turn it into `error <message>` in a single place. That way no error leaves the state half-changed: validate everything before modifying the map.

### Language differences that matter

- **Python**: [json.loads](https://docs.python.org/3/library/json.html#json.loads "Decodes a JSON document") returns `int` or `float`; `True` is also an `int`, so exclude booleans before accepting a component. Convert `2.0` to `int` before storing it so you print `2`.
- **TypeScript**: [Number.isInteger](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/isInteger "Tells whether a number has no fractional part") solves the case; remember that `typeof null` is `"object"` and that an array is also an object (`Array.isArray`).
- **Go**: decode with [json.Unmarshal](https://pkg.go.dev/encoding/json#Unmarshal "Decodes JSON into Go values") into a `map[string]any` so you can validate field by field; numbers arrive as `float64`. If you decode into a `struct`, a wrong type fails the whole line and you will not know which field to report.

### Debugging

- Tests fail with "stdout bytes differ" and you see extra empty lines: print nothing for blank lines and end every answer with exactly one `\n`.
- `get` prints `2.0` or `1e2`: store components as integers.
- An error stops your program: command errors go to stdout and the session continues; only an unexpected failure should end the process.
- `stats` shows a dimension after a rejected `upsert`: fix the dimension only when the vector is accepted.

### Acceptance criteria

- Inserts vectors, reads them with `get`, and reports `stats`.
- Replaces the vector of an existing id.
- Deletes a vector and no longer finds it.
- Reports `not found` when deleting an unknown id.
- Reports an empty store without a dimension.
- Rejects vectors of another dimension without changing state.
- Keeps the dimension even after the store becomes empty.
- Accepts integer-valued JSON numbers and prints them as integers.
- Rejects invalid components without fixing the dimension.
- Validates the identifier format.
- Requires metadata with string values.
- Reports malformed lines and keeps processing.
- Validates fields in the documented order.
