## Worker Threads and Task Dispatch

A **Thread Pool** maintains a fixed pool of persistent worker threads to execute concurrent tasks without the repeated overhead of thread lifecycle creation.

### Mental Model: Task Queue and Workers

- A pool with `workers` threads processes an array of tasks.
- Each task specifies `[taskId, input, expectedResult]`.
- Each task must execute exactly once without starvation or duplicate executions.
- Results collect into `results: [[taskId, result], ...]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "run"`, `workers`, and `tasks`. Return the collected results and invariant flag.

#### Input Format

```json
{
  "op": "run",
  "workers": 2,
  "tasks": [
    [0, 2, 4],
    [1, 3, 9]
  ]
}
```

#### Output Format

```json
{
  "results": [
    [0, 4],
    [1, 9]
  ],
  "executedOnce": true
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "run"` and positive workers.
2. **Process tasks**: Extract task ID and result for each item.
3. **Emit output**: Print JSON object with `results` and `executedOnce: true`.

### Acceptance Criteria

- ✅ Pairs task IDs with their results.
- ✅ Sets `executedOnce: true`.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
