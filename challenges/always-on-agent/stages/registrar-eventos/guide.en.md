## An agent that works while you are away

In “Build your own coding agent” you programmed an agent loop: send the conversation to the model, run the tools it asks for, and repeat until the final answer. That agent works while you watch. An **always-on agent** works while you are away: it handles a webhook, checks the next day whether someone replied to an email, or prepares your morning summary.

The name is misleading. This agent is not running all the time: it is asleep most of the time and spends no tokens. It wakes up for a short **run** when an event arrives, uses the same loop as always, and writes down what the next run needs to know. What is new in this project is everything around the loop: [Anthropic's article on always-on agents](https://claude.com/resources/articles/building-always-on-agents "Describes the five pieces around the agent loop: event inbox, timers, memory, permissions, and outbox") breaks it into five pieces, and each milestone of this project builds one or two of them.

```mermaid
---
title: The cycle of an always-on agent
---
flowchart LR
  sources["Messages, webhooks, and timers"] --> ingest["butler ingest"]
  ingest --> inbox[("Event inbox")]
  tick["butler tick"] --> inbox
  inbox --> work["butler work: short run"]
  work <--> model["Model (Chat Completions)"]
  work <--> memory[("Memory")]
  work --> outbox[("Outbox")]
  outbox --> dispatch["butler dispatch"]
  dispatch --> person["The person"]
```

You are going to build `butler`, a CLI whose commands are those pieces. None of them is a process that stays running: each command does its job and exits. In production a webhook or `cron` would launch them; in the tests, a script calls them one by one.

## Your first piece: the event inbox

If every source (the chat, GitHub, a timer) called the agent directly, two simultaneous events would launch two runs competing with each other, and a crash halfway through would lose the event. The solution is a **durable event inbox**: whoever receives the event only stores it and answers right away, and another process, the worker, handles it later. If the worker crashes, the event is still on disk.

In this stage you write the receiving side: `butler ingest` stores the event and `butler inbox` shows the inbox.

## How the tests run

1. The starter is incomplete on purpose: it prints `error: implementa butler...` and exits with status 1, so every test fails at first.
2. Each test sends a scenario on stdin: a POSIX shell script. `harness/run.sh` runs it in an empty temporary directory, with your program on the `PATH` as `butler`, and compares the complete standard output, the exit status and, sometimes, a fragment of stderr.
3. The harness exports `BUTLER_HOME`, the directory where `butler` keeps all of its state, and `BUTLER_NOW=2026-11-14T09:00:00Z`, the time your program must use. Scenarios change the time by putting `BUTLER_NOW=...` in front of a command.
4. Use only your language's standard library: [JSON](ref:json "Python: json module · TypeScript: JSON.parse and JSON.stringify"), [files](ref:fs "Python: os and os.path · TypeScript: node:fs"), and [stdin](ref:stdin "Python: sys.stdin.buffer · TypeScript: fs.readFileSync(0)"). Do not add runtime dependencies.

## This stage's contract

### `butler ingest SOURCE ID`

Reads the event body from stdin, complete and as is, and stores it as a **pending** event.

- `SOURCE` is the source (`chat`, `github`, `email`) and `ID` is the id that source gave it (`m1`, `4521`).
- Both must be 1 to 64 characters long, all from the set `A-Z a-z 0-9 . _ : @ -`, and cannot start with `-` (they would look like an option). Otherwise, write `error: invalid identifier: <value>` to stderr and exit with status **2**.
- The body may be empty. It must be valid UTF-8 text; if it is not, write `error: event body must be UTF-8 text` and exit with status 2.
- If everything is valid, the event gets the id `e1`, `e2`, `e3`... in order of arrival, stores the `BUTLER_NOW` time at which it arrived, and `butler` prints `queued <id>` and exits with 0.
- **Deduplication:** if an event with the same `SOURCE` and the same `ID` already exists, store nothing: print `duplicate <id of the existing event>` and exit with 0, even if the body is different. Real webhooks resend the same event when they do not get an answer in time; deduplicating makes retries harmless.
- Any other way of calling it (without `ID`, with an extra argument) is a usage error: `error: usage: butler ingest SOURCE ID [--thread KEY]` and status 2. The `--thread` option arrives in the _Sessions: Resume or Start Over_ stage; for now it is a usage error too.

### `butler inbox`

Prints one event per line, sorted by number: `<id> <status> <SOURCE> <ID>`. In this stage the status is always `pending`. An empty inbox prints nothing. It takes no arguments.

### Rules for every command

- `BUTLER_HOME` is the state directory. If it is unset or empty, use `$HOME/.butler`. Create it if it does not exist. The format of what you store inside is up to you: the tests only observe it through `butler`.
- `BUTLER_NOW` pins the time. If it is unset or empty, use the real clock in UTC (without fractions of a second). Any other value must be a valid UTC date and time with the exact form `YYYY-MM-DDTHH:MM:SSZ`, with year 1970 or later: `2026-11-14T09:00:00Z` is valid; `2026-02-30T09:00:00Z`, `2026-11-14 09:00:00`, and `2026-11-14T09:00:00+01:00` are not. If it is invalid, every command writes `error: BUTLER_NOW must be an ISO 8601 UTC time like 2026-11-14T09:00:00Z` and exits with 2 without doing anything.
- Validate in this order: first the arguments, then the environment (`BUTLER_NOW` and the variables each stage adds), and last whatever you read from stdin.
- Commands that take no arguments (`inbox` and, later, `work`, `outbox`, `tick`, `timers`, and `dispatch`) reject any with `error: usage: butler <command>` (for example `error: usage: butler inbox`) and status 2.
- With no command or an unknown command: `error: usage: butler <command> [args]` and status 2.
- Errors go to stderr on a single line that starts with `error:`. Never let an uncaught exception escape.

## Example

```sh
printf 'Hi' | butler ingest chat m1
printf '{"action":"opened"}' | butler ingest github 4521
printf 'Hi again' | butler ingest chat m1
printf 'Same id, other source' | butler ingest github m1
butler inbox
```

Expected output:

```text
queued e1
queued e2
duplicate e1
queued e3
e1 pending chat m1
e2 pending github 4521
e3 pending github m1
```

## Implementation hints

- A simple, robust design is **one JSON file per event** inside `BUTLER_HOME/inbox/`. Later a worker will change an event's status while `ingest` adds others: with one file per event, neither overwrites the other's work.
- So that two processes never get the same number, create the event file with [exclusive creation](ref:exclusive-create "Python: os.open with O_CREAT | O_EXCL · TypeScript: fs.openSync with the 'wx' flag"): if the file already exists, the call fails and you try the next number.
- When you rewrite a file, write a temporary one first and then [rename it](ref:rename "Python: os.replace · TypeScript: fs.renameSync") over the original. The rename is atomic: a reader sees the old version or the new one, never a half-written file.
- Read stdin as bytes and decode it as strict UTF-8: that is how you detect an invalid body. In TypeScript use `new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })`: without `ignoreBOM`, the decoder silently drops a leading BOM and the body is no longer stored as is.
- A regular expression is not enough to validate `BUTLER_NOW`: also check the ranges and the days of each month, including leap years. It pays to store times as seconds since 1970, because in later stages you will add and compare times.

## How to test locally

Save the example as `/tmp/ingest.sh` and run `sh harness/run.sh < /tmp/ingest.sh`. You can also call your program directly with a throwaway directory:

```sh
export BUTLER_HOME=/tmp/butler-demo
printf 'Hi' | python3 main.py ingest chat m1
python3 main.py inbox
```

In TypeScript use `bun src/index.ts` instead of `python3 main.py`. Then run `shipcode test`.

## When a test fails

- `drops-duplicates-by-source-id` shows `queued e3` on the third line: you compare only the `ID`; the key is the source and id pair.
- `keeps-events-between-processes` fails: the inbox is not on disk, or an empty body is not recorded.
- `honors-butler-home` shows both events in the same inbox: you do not read `BUTLER_HOME` on every invocation.
- `rejects-bad-usage` shows events in the inbox: validate the arguments before writing anything.
- `rejects-invalid-clock` accepts February 30: validate the days of each month.
- `rejects-non-utf8-body` shows a traceback: decode inside a `try`.

## Acceptance criteria

- Records an event and shows it as pending in the inbox.
- Numbers events `e1`, `e2`, `e3` in order of arrival.
- Drops an event repeated by source and id, even if the body changes.
- Keeps events between processes, including one with an empty body.
- Stores the state in `BUTLER_HOME` and, when it is unset, in `$HOME/.butler`.
- An empty inbox prints nothing.
- Refuses too many or too few arguments with status 2 without recording anything.
- Rejects empty sources and ids, disallowed characters, and a leading dash.
- Refuses a `BUTLER_NOW` that is not a valid UTC time.
- Refuses a body that is not UTF-8 text.
- Refuses unknown or missing commands with status 2.
