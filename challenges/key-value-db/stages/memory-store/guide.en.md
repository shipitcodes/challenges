## The engine you are about to build

Over the next stages you will build `kv`, an embedded key-value storage engine in the style of LevelDB and RocksDB: a write-ahead log, a sorted memtable, immutable SSTables with a sparse index and a Bloom filter, and levelled compaction. Every stage adds one mechanism, and every earlier test keeps running, so the engine only grows.

This first stage sets the interface that never changes afterwards: a **command session**. Your program receives commands on stdin, one per line, and answers each one on stdout. In this stage the data lives only in memory, for the duration of one session.

## How the tests run your program

The starter's `shipcode.yml` has two commands:

- `build` compiles your program into `.shipcode/app`.
- `run` is `sh harness/run.sh`, the test harness shipped with the starter. Do not modify it.

Each test sends the harness a short **scenario**: a POSIX `sh` script. The harness creates an empty temporary workspace, puts your program on the `PATH` under the name `kv`, runs the scenario with `sh -e` (it stops at the first command that fails) and compares the scenario's stdout and exit code with the expected ones. A typical scenario looks like this:

```sh
kv data <<'EOF'
put language go
get language
EOF
```

`kv data` starts one session over the directory `data`, and the [heredoc](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_07_04 "Feeds the following lines to the command's stdin, up to the closing word") `<<'EOF' … EOF` becomes its stdin. Expected stdout:

```text
ok
value go
```

### The session contract

- Your program is invoked as `kv <dir>`. The directory will hold the database files from the write-ahead-log stage on; **in this stage you may ignore it**.
- Read stdin until end of file. Each line (ending in `\n`) is one command.
- Write exactly one response line per command, in the same order, each ending in `\n`.
- At end of file, exit with code 0.
- Keep diagnostics off stdout: tests compare stdout byte for byte.

## Commands in this stage

- `put <key> <value>` stores the value for the key, replacing any previous one, and answers `ok`.
- `get <key>` answers `value <value>` (the word `value`, one space, the stored bytes) or `not_found`.
- `delete <key>` removes the key and answers `ok`; deleting an absent key is not an error.

A key is one or more bytes without spaces; the value is everything after the space that follows the key. The next stage pins down the complete grammar (spaces inside values, empty values, malformed lines). The tests in this stage only use simple words.

`delete` always answers `ok`: like a real LSM engine, it is a _blind write_ that does not first check whether the key exists. That choice becomes important when deletes have to travel to disk as tombstones.

## Mental model

```mermaid
---
title: One kv session
---
flowchart LR
  stdin[stdin lines] --> parse[parse command]
  parse --> engine[storage engine]
  engine --> resp[one response line]
  resp --> stdout[stdout]
```

Keep the **session loop** (read a line, parse it, print the response) separate from the **engine** (put, get, delete). In later stages the engine grows a log, a memtable and files on disk, but the session loop and these three commands keep exactly the same behavior. A clean boundary now saves you a rewrite later.

## Implementation direction

- Read stdin as **bytes**, not as text. Later stages send keys that are not valid UTF-8. A [buffered line reader](ref:line-reader "Reads input up to a delimiter byte and returns the bytes untouched") works well: `ReadBytes('\n')` on a `bufio.Reader` in Go, `read_until(b'\n', …)` in Rust (not `lines()`, which requires UTF-8).
- Remove only the final `\n` from each line.
- A [hash map](ref:map "Unordered key-value table with constant-time lookups") from key bytes to value bytes is enough for now: `map[string][]byte` in Go, `HashMap<Vec<u8>, Vec<u8>>` in Rust.
- Buffer stdout and flush it before exiting. A buffered writer that is never flushed loses the end of the transcript.

## Edge cases the tests cover

- `get` before any `put` of that key answers `not_found`.
- A second `put` replaces the value.
- `delete` of an absent key answers `ok`; a later `get` answers `not_found`.
- A key can be written again after being deleted.
- Keys are case-sensitive: `Key`, `key` and `KEY` are three different keys.
- Ten keys in one session coexist without interfering.

## How to test locally

Build with the `build` command from your `shipcode.yml`, then feed a scenario to the harness:

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put language go
get language
get missing
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

You can copy the stdin of any test that `shipcode test` reports into a file and replay it the same way. When the stage passes locally, run `shipcode test`, and then `shipcode submit`.

## Debugging tips

- `error: implementa la sesión de comandos de kv`: you are still running the unfinished starter (it fails every test on purpose), or the build did not run.
- The last responses are missing: stdout was never flushed.
- Empty lines appear between responses: you kept the line's `\n` and then printed another one.
- The test times out: your program waits for something other than end of file.

## Acceptance criteria

- `put` stores a value and `get` returns it as `value <value>`.
- `get` of an absent key answers `not_found`.
- A key is absent before its `put` and present after it.
- A second `put` replaces the value.
- `delete` makes the key absent.
- Deleting an absent key still answers `ok`.
- A key can be written again after being deleted.
- Keys are case-sensitive.
- Ten keys coexist and read back correctly.
