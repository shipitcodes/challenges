## Time is an event too

Your agent already reacts to whatever arrives. But much of an assistant's work is **checking back later**: “Ana said she would send the invoice soon; check at 10 whether it has arrived”. Nobody is going to write to the agent at 10. It has to leave itself a reminder.

The article calls this a **follow-up**: a deadline the agent sets for itself. The important rule is where it lives and who fires it:

- Timers live in **their own** durable store, separate from the inbox.
- A **scheduler** checks the timers and, for each one that is due, **adds an event to the inbox**. It never calls the model or starts a run: that is still the worker's job alone.

That way there is a single way into the agent (the inbox), and everything you have already built still applies: deduplication, batches, a single worker, and crash recovery.

```mermaid
---
title: A follow-up from start to finish
---
sequenceDiagram
  participant W as butler work
  participant T as Timers
  participant S as butler tick
  participant I as Inbox
  W->>T: set_followup stores f1 when the run finishes
  S->>T: anything due at 10:00?
  S->>I: timer f1 event
  S->>T: f1 becomes done
  W->>I: takes the event in a new run
```

## The contract

### The `set_followup` tool

Declare it alongside `send_message`:

```json
{
  "type": "function",
  "function": {
    "name": "set_followup",
    "description": "Wake up later to check on something. The scheduler turns the follow-up into an event at that time.",
    "parameters": {
      "type": "object",
      "properties": {
        "at": {
          "type": "string",
          "description": "When to wake up, as an ISO 8601 UTC time like 2026-11-14T10:00:00Z"
        },
        "note": {
          "type": "string",
          "description": "What to check when the follow-up fires"
        }
      },
      "required": ["at", "note"]
    }
  }
}
```

- First validate the arguments as for any tool: a JSON object, with `at` and `note` as strings.
- `at` must have the `BUTLER_NOW` format; otherwise, `error: invalid arguments: at must be an ISO 8601 UTC time`.
- `at` must be **later** than the time of the run; if it is the same or earlier, `error: at must be in the future`.
- If everything is valid, reserve the next follow-up id (`f1`, `f2`... after the ones already stored) and return `Follow-up <id> set for <at>`.
- Like messages, follow-ups are stored **when the run finishes successfully**. A run that fails or is interrupted leaves no follow-ups.

### `butler timers`

Lists the follow-ups in order of number: `<id> <status> <at> <note>`, with the status `pending` or `done` and the note encoded as a JSON string, just like the text in `butler outbox`. It takes no arguments.

### `butler tick`

The scheduler. It takes no arguments and uses the `BUTLER_NOW` time:

1. Take the `pending` follow-ups whose `at` is the same as or earlier than the current time, sorted by `at` and, for the same time, by number.
2. For each one, record an event with source `timer`, id equal to the follow-up's (`f1`), body equal to the note, and arrival time equal to the current time, with the same deduplication as `butler ingest`. Print `queued <event> timer <follow-up>`, or `duplicate <event> timer <follow-up>` if the event already existed.
3. Mark the follow-up as `done`.

If nothing is due, it prints nothing. `tick` never calls the model. `timer` events are events like any other: they form batches by their source and open a new session.

Deduplication makes `tick` safe to repeat: if it died between recording the event and marking the follow-up, the next `tick` would find the event and only mark the follow-up.

## Example

```sh
printf 'Ana: I will send the invoice soon.' | butler ingest email e-81
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"set_followup","arguments":"{\"at\":\"2026-11-14T10:00:00Z\",\"note\":\"Check whether Ana replied about the invoice\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
BUTLER_NOW=2026-11-14T09:59:59Z butler tick
BUTLER_NOW=2026-11-14T10:00:00Z butler tick
butler timers
butler inbox
```

Expected output:

```text
queued e1
run s1 e1: nothing to send
queued e2 timer f1
f1 done 2026-11-14T10:00:00Z "Check whether Ana replied about the invoice"
e1 done email e-81
e2 pending timer f1
```

The first `tick` printed nothing: at 09:59:59 the follow-up was not due yet. When the worker handles `e2`, the model will receive `[e2] timer f1 at 2026-11-14T10:00:00Z` followed by the note.

## Implementation hints

- Reuse the `BUTLER_NOW` validation for `at` and compare times as seconds since 1970.
- One file per follow-up (for example `timers/f1.json`) works just like the inbox.
- The function that records an event in `butler ingest` is the same one `tick` needs: separate it from the code that reads arguments and stdin.

## How to test locally

Save the example as `/tmp/followup.sh` and run `sh harness/run.sh < /tmp/followup.sh`. Add a `model-reply` and `BUTLER_NOW=2026-11-14T10:00:05Z butler work` at the end to see the follow-up's run. Then run `shipcode test`.

## When a test fails

- `sets-a-followup` does not list `f1`: store the follow-ups when you commit the run.
- `tick-enqueues-due-followups` enqueues at 09:59:59: compare with “the same or earlier”, not with “earlier than the time plus a margin”.
- `tick-enqueues-due-followups` shows a request 3: `tick` must not call the model.
- `rejects-past-or-invalid-times` accepts `2026-11-14T09:00:00Z`: the time of the run is not in the future.
- `due-followups-in-time-order` enqueues `f1` before `f2`: sort by `at`, not by number.
- `followups-commit-with-the-run` lists a follow-up: a failed run commits nothing.

## Acceptance criteria

- Declares `set_followup` with its JSON Schema.
- Stores the follow-up when the run finishes and lists it.
- `tick` enqueues the due follow-ups without calling the model.
- The follow-up's event is handled in a new run.
- Answers past, current, or malformed times with an error.
- Enqueues the due follow-ups by time and handles them in a single batch.
- A follow-up from a failed run is not stored.
- `tick` with nothing due prints nothing.
