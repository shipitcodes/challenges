## Several messages, one reply

People do not write one perfect message: they write three in a row. “What do I have today?”, “and tomorrow?”, “never mind tomorrow”. If the worker handles each one separately, the agent answers three times, the second answer is already stale when it arrives, and you pay three times for the prompt tokens.

The solution is to handle events in **batches**: when a run starts, it takes every pending event that belongs to the same conversation and sends them together in a single `user` message. The model sees the whole conversation and answers once.

## The batch contract

- An event's **key** is its source (`SOURCE`). In the _Sessions: Resume or Start Over_ stage you will be able to group by thread with `--thread`.
- For each run, the worker looks for the oldest pending event (the one with the lowest number). The batch is that event plus **every pending event with the same key**, in order of number.
- The `user` message contains each event of the batch in the format from the previous stage, separated by a blank line:

  ```text
  [e1] chat m1 at 2026-11-14T08:59:30Z
  Line one
  line two

  [e2] chat m2 at 2026-11-14T08:59:58Z
  Second message
  ```

- The run line lists the batch's ids separated by commas: `run s1 e1,e2,e3: sent m1`.
- Every event in the batch shares the outcome of the run: if it finishes successfully, they all become `done`; if it reaches the step limit, they all become `failed`.
- After the batch, the worker looks for the oldest pending event again, until none of the events that were pending at startup is left.

For example, with `chat m1`, `github 7`, and `chat m2` pending (`e1`, `e2`, `e3`), the first run handles `e1,e3` (the two `chat` events) and the second one, `e2`.

## Example

```sh
printf 'What do I have today?' | butler ingest chat m1
printf 'And tomorrow?' | butler ingest chat m2
printf 'Never mind tomorrow.' | butler ingest chat m3
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Today: dentist at 17:00.\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
butler work
butler outbox
model-requests messages 1
```

Expected output:

```text
queued e1
queued e2
queued e3
run s1 e1,e2,e3: sent m1
m1 pending "Today: dentist at 17:00."
request 1: 2 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nWhat do I have today?\n\n[e2] chat m2 at 2026-11-14T09:00:00Z\nAnd tomorrow?\n\n[e3] chat m3 at 2026-11-14T09:00:00Z\nNever mind tomorrow."}
```

## Implementation hints

- Compute the batch when the run starts, from the events pending at that moment.
- Join the blocks with `"\n\n"` and do not end them with a newline: each block already carries the body exactly as it arrived.
- If you store one event per file, marking the batch as `running` means rewriting those files; leave the others alone.

## How to test locally

Save the example as `/tmp/batch.sh` and run `sh harness/run.sh < /tmp/batch.sh`. Add a `printf 'Build failed' | butler ingest github 7` between the chat messages and check that the worker makes two runs. Then run `shipcode test`.

## When a test fails

- `batches-pending-messages` shows three runs: you are not grouping by source.
- `separates-sources` shows `e1,e2,e3` together: group only the events with the same key.
- `separates-sources` starts with `e2`: the batch starts from the oldest pending event.
- `renders-every-event` fails at the break between blocks: separate them with a blank line, with no trailing newline.
- `failed-batch-fails-every-event` leaves an event `running`: apply the outcome to every event in the batch.

## Acceptance criteria

- Gathers the pending messages from one source into a single run.
- Shows each event with its id, source, arrival time, and body.
- Handles each source in its own run, starting with the oldest event.
- A batch produces a single reply and two requests to the model.
- Does not resend events already handled in later runs.
- If the batch reaches the step limit, all of its events fail.
