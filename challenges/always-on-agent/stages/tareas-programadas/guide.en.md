## What happens every day

Follow-ups are one-off deadlines the agent sets for itself. The other kind of timer is the **scheduled task**: something recurring with a known cadence, such as “prepare the daily summary every morning at 9” or “check the build every hour”. The person defines it, not the agent.

A scheduled task has a trap that follow-ups do not: **downtime**. If the machine was off for five hours and the task is hourly, there are five due occurrences when it comes back. Enqueuing them all would fire five runs in a row with the same purpose: a burst nobody wants. The rule in this stage is to enqueue **only the most recent due occurrence** and advance the task to its next future occurrence.

## The contract

### `butler schedule add NAME START EVERY`

Creates a task with the text it reads from stdin, which must be UTF-8 like an event body (otherwise: `error: schedule text must be UTF-8 text` and status 2).

- `NAME`: 1 to 64 characters from `A-Z a-z 0-9 . _ -`, not starting with `-` (`:` and `@` are not allowed either: they are used in each occurrence's id). Otherwise: `error: invalid identifier: <value>` and status 2.
- `START`: the first occurrence, in the `BUTLER_NOW` format. Otherwise: `error: invalid time: <value>` and status 2.
- `EVERY`: a positive integer without leading zeros followed by a unit, `m` (minutes), `h` (hours), or `d` (24-hour days): `90m`, `2h`, `1d`. Otherwise: `error: invalid interval: <value>` and status 2.
- Any other form (too many or too few arguments, a subcommand other than `add`): `error: usage: butler schedule add NAME START EVERY` and status 2.
- If a task with that name already exists: `error: schedule <NAME> already exists`, status **1**, and the existing task does not change.
- The checks go in this order: shape of the arguments, `NAME`, `START`, `EVERY`, `BUTLER_NOW`, the text, and last whether the name already exists.
- If everything is valid, the next occurrence is `START` (even if it has already passed), and it prints `schedule <NAME> next <START>`.

### `butler tick` with tasks

After the follow-ups, `tick` checks the tasks in order of name (byte by byte). For each one whose next occurrence is the same as or earlier than the current time:

1. Compute the **most recent due occurrence**: the last one in the series `next, next + EVERY, next + 2·EVERY...` that does not go past the current time.
2. Record an event with source `schedule`, id `<NAME>@<occurrence>` (for example `digest@2026-11-14T09:00:00Z`), the task's text as the body, and the current time as the arrival. Print `queued <event> schedule <id>` or `duplicate <event> schedule <id>`.
3. Advance the next occurrence to that occurrence plus `EVERY`.

Occurrences before the most recent one are skipped without a trace. The id includes the occurrence, so deduplication protects tasks too: two `tick` calls on the same occurrence produce a single event.

### `butler timers` with tasks

After the follow-ups, it lists the tasks in order of name:

```text
schedule <NAME> every <EVERY> next <next occurrence> <text as a JSON string>
```

## Example

```sh
printf 'Check the build' | butler schedule add build 2026-11-14T09:00:00Z 1h
BUTLER_NOW=2026-11-14T13:30:00Z butler tick
butler timers
BUTLER_NOW=2026-11-14T13:59:59Z butler tick
BUTLER_NOW=2026-11-14T14:00:00Z butler tick
butler inbox
```

Expected output:

```text
schedule build next 2026-11-14T09:00:00Z
queued e1 schedule build@2026-11-14T13:00:00Z
schedule build every 1h next 2026-11-14T14:00:00Z "Check the build"
queued e2 schedule build@2026-11-14T14:00:00Z
e1 pending schedule build@2026-11-14T13:00:00Z
e2 pending schedule build@2026-11-14T14:00:00Z
```

At 13:30 the occurrences from 09:00 to 13:00 were due, but only the 13:00 one was enqueued. The model will receive `[e1] schedule build@2026-11-14T13:00:00Z at 2026-11-14T13:30:00Z` followed by the text.

## Implementation hints

- Do not advance the task one `EVERY` at a time until you reach the current time: compute how many whole intervals fit with an integer division, `k = (now - next) // interval`, and the occurrence is `next + k · interval`.
- Store the next occurrence as [seconds since 1970](ref:utc-time "Python: calendar.timegm and time.gmtime · TypeScript: Date.UTC and Date.prototype.toISOString") and the interval in seconds; show `EVERY` exactly as the person wrote it.
- In TypeScript, `new Date(seconds * 1000).toISOString()` includes milliseconds (`.000Z`): strip them before printing.

## How to test locally

Save the example as `/tmp/schedule.sh` and run `sh harness/run.sh < /tmp/schedule.sh`. Also try a `90m` interval with a `tick` at 12:15: the enqueued occurrence must be the 12:00 one. Then run `shipcode test`.

## When a test fails

- `no-burst-after-downtime` shows five events: you enqueue every due occurrence instead of the most recent one.
- `tick-enqueues-the-occurrence` enqueues the same occurrence twice: advance the next occurrence after enqueuing.
- `interval-units` lists the tasks in creation order: sort them by name.
- `followups-before-schedules` enqueues the task before the follow-up: `tick` checks the follow-ups first.
- `validates-schedule-arguments` accepts `0h` or `5w`: the interval is a positive integer with the unit `m`, `h`, or `d`.

## Acceptance criteria

- Creates a scheduled task and lists it with its next occurrence.
- `tick` enqueues the due occurrence and advances to the next one.
- After downtime, enqueues only the most recent occurrence.
- Understands minutes, hours, and days, and lists the tasks by name.
- A task with a future start is not enqueued early.
- The occurrence is handled like any other event.
- `tick` enqueues the follow-ups first and then the scheduled tasks.
- Refuses invalid names, times, and intervals with status 2.
- Refuses a repeated name with status 1 without changing the task.
