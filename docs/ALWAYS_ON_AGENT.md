# always-on-agent: design and verification

Date: 2026-11-15. Status: `beta`. The project builds the architecture around an
unchanged agent loop described in
[Building always-on agents](https://claude.com/es/resources/articles/building-always-on-agents):
event inbox, timers, memory, permissions, and outbox. This record replaces the
`soon` plan and documents the contract as built, the decisions taken while
building it, and the evidence behind the `beta` status.

## Charter

**Learner.** Has finished `coding-agent` or knows the same material: the Chat
Completions API, `tool_calls`, and a ReAct loop with a step limit.
Intermediate Python or TypeScript, comfortable with files, JSON, processes,
environment variables, and signals.

**Artifact.** `butler`, a single-user background agent CLI. It is not a daemon:
every command is a short process, and the always-on cycle is their composition
(`cron` or a webhook would call them in production; tests call them step by
step). All state lives under `BUTLER_HOME` (default `$HOME/.butler`); its
format is the learner's choice except `memory/` and `policy.json`, which tests
seed.

**Difficulty and effort.** Intermediate, 20 hours, 13 stages, 114 tests. The
difficulty is failure handling (deduplication, one worker, crash recovery,
transactional effects, retries), not algorithms.

**Tracks.** Python 3 and TypeScript on Node.js 22.18 or later, standard library
only. Both starters ship the same harness behavior.

## Contract

| Command                                  | Output                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `butler ingest SOURCE ID [--thread KEY]` | `queued eN` or `duplicate eN` (same source and id); body read from stdin                         |
| `butler inbox`                           | `eN <status> SOURCE ID[ thread=KEY][ failures=N]`                                                |
| `butler work`                            | `recover eN: <status> (failures=N)` lines, then `run sN e1,e2: <outcome>` per run                |
| `butler outbox`                          | `mN <status>[ failures=N][ retry=T] "<text as JSON>"`                                            |
| `butler tick`                            | `queued eN timer fN` and `queued eN schedule NAME@T` lines                                       |
| `butler timers`                          | `fN <status> T "<note>"` and `schedule NAME every D next T "<text>"`                             |
| `butler schedule add NAME START EVERY`   | `schedule NAME next T`; text read from stdin                                                     |
| `butler approve ID allow\|deny`          | `queued eN` or `duplicate eN`                                                                    |
| `butler dispatch`                        | `delivered mN`, `retry mN at T (cause)`, `failed mN (cause)`, `waiting mN until T`, `paced: ...` |

A run outcome is `sent m1 m2`, `nothing to send`, `waiting for approval aN`
(possibly combined: `sent m1, waiting for approval a1`), or
`failed: step limit reached (N)`.

Conventions: exit 0 success, 1 runtime failure, 2 usage error; a second worker
that finds a live lock writes `inbox busy` to stderr and exits 0. Every command
validates `BUTLER_NOW` (`YYYY-MM-DDTHH:MM:SSZ`, UTC, year 1970 or later; real
clock when unset). Environment: `OPENROUTER_BASE_URL`, `OPENROUTER_API_KEY`,
`OPENROUTER_MODEL` (as in `coding-agent`), `BUTLER_MAX_STEPS` (10),
`BUTLER_MAX_ATTEMPTS` (3), `BUTLER_RECENT_MESSAGES` (5),
`BUTLER_MAX_SESSION_MESSAGES` (40), `BUTLER_MAX_MESSAGES_PER_HOUR` (10),
`BUTLER_SERVICE_URL`.

The model sees a fixed two-line system prompt (preamble and current time),
followed by `## Instructions`, `## Memory index`, and
`## Already told the person` sections when they have content; one `user`
message renders the batch as `[eN] SOURCE ID at T` plus the body per event. The
tools are `send_message`, `set_followup`, `memory_read`, `memory_write`, and
`send_email`, with exact JSON Schemas in the guides.

## Decisions taken while building

- **Cumulative stability drove the order.** Every later stage re-runs earlier
  tests, so no stage may change an earlier observable output. Sessions resume
  only for events with an explicit `--thread` (stage 10) and for approvals
  (stage 12); events without a thread, follow-ups, and scheduled occurrences
  always start a new session. Session numbers are reserved when a run starts,
  so a crashed run never reuses one.
- **Effects commit at the end of a run.** Messages, follow-ups, approvals, and
  the session transcript are written only when a run ends normally (final
  answer or deferral). A crashed or failed run leaves nothing behind, so a
  retry never duplicates a message (the transactional outbox idea). Memory
  writes and `send_email` are immediate by design, and the guides say why.
- **Batching by key.** The batch key is the thread when present and the source
  otherwise; approval events always run alone. Events that arrive mid-run wait
  for the next run, which the same worker performs before exiting.
- **Failures versus the step limit.** Crashes and model errors count toward
  `BUTLER_MAX_ATTEMPTS` and return events to `pending`; the step limit fails
  events immediately without counting, since a retry would loop again. A model
  error stops the worker.
- **Approvals are outbox messages.** A deferral writes `approval aN: <tool>
<raw arguments>` to the outbox and resumes the session when `butler approve`
  enqueues the decision as an `approval` event. `timer`, `schedule`, and
  `approval` are reserved sources for `ingest`.
- **The dispatcher keeps order.** A retryable failure (429, 5xx, no response)
  stops the pass; permanent errors fail the row and continue; retries back off
  30·2^(n−1) seconds on the injected clock; pacing counts deliveries in the
  trailing hour; every request carries `Idempotency-Key: mN`.
- **Positional `schedule add` arguments** replaced the options of the draft
  plan, and missed occurrences collapse into the most recent one.
- **Non-goals:** a long-running daemon, several users, real chat or email
  integrations, prompt-injection classifiers, a credential proxy, message
  volume evals, compaction by summarization, and memory consolidation. The
  last guide lists them as next steps.

## Assessment design

Pattern B (workspace scenario) plus Pattern D (scripted peers). `harness/run.sh`
starts a fake model and a fake delivery service on free loopback ports and puts
these helpers on `PATH`: `model-reply [--hold] [STATUS|drop]`, `model-wait N`,
`model-release`, `model-requests [messages [N] | system N | tools [NAME]]`,
`service-reply [STATUS|drop]`, and `service-requests [N]`. A held reply is
recorded before it is held and abandoned when the client disconnects, so the
single-worker and crash tests are ordered by events, never by sleeps.
Background workers in scenarios always write to files. The `messages` view
prints the system message as `{"role":"system"}`; the `system N` view prints it
in full, so most tests do not depend on the system prompt.

## Verification

Reference implementations, generators, and oracles are kept outside the
repository with the other projects' references.

- A Python reference generated every expected output. With
  `BUTLER_REF_STAGE=k` it disables every later feature: each stage's tests pass
  at every level from their own stage to 13 (797 runs, 0 failures).
- An independent TypeScript reference, written by a separate author from the
  Spanish guides only, passed 112 of the then 113 tests on its first full run.
  That failure and every other gap it reported were fixed in both locales: a
  permanent delivery error adds no failure, the usage error of argument-less
  commands, validation order, recovery not affecting the exit
  status, no `run` line after a model error, the empty tool name, tool rules
  checked after the policy, deferral at the step limit, a reserved session
  belonging to its thread, atomic lock creation, and the TypeScript BOM trap.
  Two new rules closed open cases (identifiers cannot start with `-`; a failed
  approval run closes its session), each with a test, and were applied to both
  references.
- Both references pass all 114 tests through their rendered starters with the
  local sandbox emulation, and the Python reference also passes under the
  TypeScript harness, which shows both harnesses print the same bytes.
- Sixteen mutants fail first in the stage that teaches their concept: no
  deduplication, final text delivered, no batching, no lock, no rescan, no
  stale-lock recovery, immediate outbox writes (also caught by the step-limit
  test of stage 2), schedule bursts, memory sections reversed, no recent
  messages, no session resume, no session budget, `ask` executed immediately,
  no idempotency key, no order preservation, and no pacing.
- Every hold and crash test passed 50 consecutive runs on each harness under
  load (700 runs), and 30 more per track with both references after the final
  changes (420 runs), with no failure. On a single CPU the slowest test used
  20% of its timeout.
- Both unfinished starters satisfy the smoke rule and fail every test
  cleanly; every guide example reproduces its printed output.

## Release checks

Before announcing, one cloud run should confirm what this repository cannot:
background processes, `kill -9` between processes of one test, and loopback
HTTP in the sandbox (the same assumptions as `coding-agent` and `bittorrent`),
and that per-test times stay well under the 10–20 s stage timeouts with Node
start-up. macOS is declared but was not exercised.
