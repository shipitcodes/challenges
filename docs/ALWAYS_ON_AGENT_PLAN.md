# always-on-agent: project charter and stage plan

Date: 2026-11-14. Status: `soon`. The landing content and milestones in
`challenges/always-on-agent/` are written from this plan. Stages, tests, and
starters do not exist yet; [readiness.json](../challenges/always-on-agent/readiness.json)
lists what must happen before the project can open as `beta`.

Source: the article
[Building always-on agents](https://claude.com/es/resources/articles/building-always-on-agents).
It describes the architecture around an unchanged agent loop through five
primitives: event inbox, timers, memory, permissions, and outbox. This project
turns each primitive into a deterministic, locally testable piece of one CLI.

## Charter

**Learner.** Has finished `coding-agent` or knows the same material: the Chat
Completions API, `tool_calls`, and a ReAct loop with a step limit. Intermediate
Python or TypeScript; comfortable with files, JSON, processes, environment
variables, and signals.

**Artifact.** `butler`, a CLI for a single-user background agent. It is not a
daemon: every command is a short process, and the always-on cycle is their
composition (a webhook or cron would call them in production; tests call them
step by step). All state lives under `BUTLER_HOME` (default `$HOME/.butler`).

**Why `butler`.** `assistant` would collide with the Chat Completions role name
in every guide and `model-requests` listing. A butler also matches the model:
it works in the background, reports outcomes instead of steps, and asks before
important actions.

**Difficulty and effort.** Intermediate, 20 hours: it combines familiar
primitives (an HTTP client, the loop, files) into a system whose difficulty is
in failure handling, not algorithms.

**Tracks.** Python and TypeScript, standard library only (the same tracks and
runtime floor as `coding-agent`: Python 3, Node.js 22.18 or later). The learner
can reuse their `coding-agent` client and loop.

### Commands (draft)

| Command                                        | Primitive   | Behavior                                                                                                        |
| ---------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `butler ingest SOURCE ID [--thread KEY]`       | inbox       | Reads the body from stdin, stores a pending event, prints `queued eN`, or `duplicate eN` for a known source id. |
| `butler inbox`                                 | inbox       | Lists events with source, id, status, and attempts.                                                             |
| `butler work`                                  | worker      | Takes the inbox lock, processes pending events in runs until none remain, exits.                                |
| `butler tick`                                  | timers      | Moves due follow-ups and schedules into the inbox as events. Never starts a run.                                |
| `butler timers`                                | timers      | Lists follow-ups and schedules with their next due time.                                                        |
| `butler schedule add NAME --start T --every D` | timers      | Creates a recurring task; its text is read from stdin.                                                          |
| `butler outbox`                                | outbox      | Lists messages and approval requests with their status.                                                         |
| `butler approve ID allow\|deny`                | permissions | Records the person's decision as an inbox event.                                                                |
| `butler dispatch`                              | outbox      | Delivers pending outbox rows over HTTP with retries, idempotency keys, and pacing.                              |

Exact output formats (event rendering for the model, listings, approval
records) are fixed while writing the references, then frozen in the guides.

### Conventions

- Exit status: 0 success, 1 runtime failure (HTTP, network, invalid response,
  storage), 2 usage error (bad arguments, invalid environment value). A second
  worker that finds the inbox locked by a live worker processes nothing, writes
  a note containing `inbox busy` to stderr, and exits 0: overlapping launches
  from cron are normal, not errors.
- Clock: every command reads the time from `BUTLER_NOW`
  (`YYYY-MM-DDTHH:MM:SSZ`, UTC) and falls back to the real UTC clock when it is
  unset. Tests always set it and never sleep to order events.
- Model: the same environment as `coding-agent` (`OPENROUTER_BASE_URL`,
  `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`) plus `BUTLER_MAX_STEPS` (default 10)
  per run.
- External service: `BUTLER_SERVICE_URL` hosts `/messages` (outbox delivery) and
  `/emails` (the external action). Tests point it at a scripted fake.
- Storage: the format of the inbox, timers, sessions, and outbox is the
  learner's choice and is only observed through the CLI. Guides recommend JSON
  files replaced atomically (write a temporary file, then rename). `memory/` and
  `policy.json` have a fixed layout because tests seed them.
- Contract messages are in English in both locales, as in the other projects.

### Tools declared to the model

- `send_message(text)`: adds a message to the outbox. It is the only way to
  reach the person; a run's final text stays in the session transcript.
- `set_followup(at, note)`: creates a follow-up timer for the current session.
- `memory_read(path)` and `memory_write(path, content)`: files confined to
  `BUTLER_HOME/memory/` with the path rules from `coding-agent`.
- `send_email(to, subject, body)`: the external action subject to the
  permission policy (`POST $BUTLER_SERVICE_URL/emails`).

A run ends in one of the article's three ways: it sent messages, it decided
nothing needed sending, or it deferred a tool call for approval.

### Non-goals

A long-running daemon or process supervision; several users or inboxes;
real chat or email integrations; prompt-injection screening and
classifier-based "auto mode"; a credential proxy; evals that tune message
volume; compaction by summarization (an over-budget session starts a new
session instead); memory consolidation ("dreaming"); multi-host locking.
Guides may describe these as next steps, but no test depends on them.

## Stage plan

Stage keys and positions below are proposals; they become permanent identities
only when the stage directories are created.

| #   | Proposed key               | Milestone              | Concept                                                                                                                                                                                                                        |
| --- | -------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `registrar-eventos`        | bandeja-de-eventos     | `ingest` stores a durable event and acknowledges at once; `(source, id)` deduplicates; `inbox` lists events; usage errors exit 2. No model yet.                                                                                |
| 2   | `atender-eventos`          | bandeja-de-eventos     | `work` runs the loop once per pending event with `send_message`; statuses move pending → running → done; a final answer without `send_message` sends nothing.                                                                  |
| 3   | `lotes-de-eventos`         | bandeja-de-eventos     | Pending events of the same thread form one batch, one run, and one reply; events of other threads get their own runs.                                                                                                          |
| 4   | `un-solo-worker`           | bandeja-de-eventos     | An inbox lock (exclusive-create file holding the owner's PID) keeps one worker active; events that arrive mid-run wait for the next run, which the same worker performs before exiting.                                        |
| 5   | `recuperacion-tras-caidas` | bandeja-de-eventos     | After `kill -9`, the next worker detects the dead owner, returns `running` events to `pending`, and counts the attempt; `BUTLER_MAX_ATTEMPTS` (default 3) marks an event `failed`; an HTTP error stops the worker with exit 1. |
| 6   | `seguimientos`             | recordatorios-y-tareas | `set_followup` stores a timer; `tick` moves due follow-ups to the inbox and marks them done; `tick` never calls the model.                                                                                                     |
| 7   | `tareas-programadas`       | recordatorios-y-tareas | `schedule add`; `tick` enqueues one event per due schedule with the source id `NAME@occurrence` (so a repeated tick is a duplicate) and advances to the first occurrence after now: no burst after downtime.                   |
| 8   | `memoria-en-archivos`      | memoria-y-sesiones     | `memory/instructions.md` and `memory/index.md` load into every run in a fixed order; `notes/` and `progress/` are read on demand with the memory tools.                                                                        |
| 9   | `lo-que-ya-dijiste`        | memoria-y-sesiones     | The last `BUTLER_RECENT_MESSAGES` (default 5) messages already sent load into every run so the agent does not repeat itself.                                                                                                   |
| 10  | `sesiones`                 | memoria-y-sesiones     | Events of a thread with an open session, follow-ups, and approvals resume their transcript; a session over `BUTLER_MAX_SESSION_MESSAGES` starts a new one, and continuity comes from memory.                                   |
| 11  | `politica-de-permisos`     | permisos-y-salida      | `policy.json` maps tools to `allow`, `block`, or `ask` (default: internal tools allow, `send_email` ask); a blocked call returns an error result so the model can take a safer route.                                          |
| 12  | `aprobaciones-diferidas`   | permisos-y-salida      | `ask` ends the run with the session saved mid-call and an approval request in the outbox; `approve` enqueues an event; the next run restores the session and appends the tool result (or the denial) before continuing.        |
| 13  | `despachador`              | permisos-y-salida      | `dispatch` posts pending rows with an `Idempotency-Key`; 5xx and network errors retry with backoff measured on the injected clock; 4xx fails the row; at most `BUTLER_MAX_MESSAGES_PER_HOUR` deliveries per trailing hour.     |

Every later stage re-runs earlier tests, so batching, locking, and recovery stay
covered once sessions and permissions exist.

## Assessment design

Pattern B (workspace scenario) plus Pattern D (scripted peers), extending the
`coding-agent` harness:

- `harness/run.sh` creates an empty workspace and `BUTLER_HOME`, starts the fake
  model and a fake service on free loopback ports, puts `butler` and the helpers
  on `PATH`, and runs the scenario with `sh -e`.
- The fake model keeps `model-reply [STATUS|drop]` and `model-requests`, and
  adds `model-reply hold`, `model-wait N` (block until request N arrived, with a
  timeout), and `model-release`. These make mid-run arrivals and crash tests
  ordered by events instead of sleeps.
- The fake service mirrors it: `service-reply` and `service-requests` for
  `/messages` and `/emails`.
- Background learner processes write to files that the scenario prints
  afterwards, so a killed or orphaned process can never hold the test pipe.

Crash scenario sketch:

```sh
printf 'Remind me about the invoice' | butler ingest chat m1
model-reply hold
butler work > w1.out 2> w1.err &
model-wait 1
kill -9 $!
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
butler work
butler inbox
```

## Verification before `beta`

- Write two independent references (Python and TypeScript), generate every
  expected output from them, and require byte-for-byte agreement.
- Mutation runs must fail in the stage that teaches each concept: no
  deduplication, no lock, no stale-lock recovery, final text delivered as a
  message, `tick` that calls the model, schedule catch-up bursts, memory loaded
  in the wrong order, a deferred call executed without approval, and retries
  without an idempotency key.
- Repeat every hold and crash test many times on a loaded machine.
- Apply the starter smoke rule (exit 1, empty stdout, `error: implementa …` on
  the first test) to both active starters.

## Cross-track risks

- Node.js has no `flock` in its standard library. The lock is an
  exclusive-create file holding the owner's PID, with liveness checked through
  `kill(pid, 0)`; both runtimes support this. Guides must explain the PID-reuse
  limitation.
- `node:sqlite` still prints an experimental warning on Node 22, so guides
  should not suggest it; Python's `sqlite3` is allowed but not needed.
- The tests rely on background processes, loopback ports, and signals, the
  same sandbox assumptions as `coding-agent` and `bittorrent` (release check 1
  in [BETA_READINESS.md](BETA_READINESS.md)).

## Related content

Once this project opens, the closing section of `coding-agent`'s `agent-loop`
guide can point to it as the next step. That is an editorial change to a beta
project and belongs in its own pull request.
