## Picking the conversation back up

Until now every run opens a new session: the model sees the event, the memory, and nothing else. That works for an isolated webhook, but not for a conversation: if the person asks “Has Ana sent the invoice yet?” and an hour later writes “let me know when she does”, the second message only makes sense together with the first.

The article distinguishes two cases: events that **continue earlier work** resume their session, and the rest start a new one. Resuming means restoring the saved transcript (`user` messages, assistant replies, calls, and results) and appending the new message at the end.

A session cannot grow forever: every message travels in every later request. When it gets too long there are two ways out, compacting it or starting another one, and both lose detail. That is why what must last goes into memory, not into the transcript. Here you choose the simple way out: start another session.

## The contract

### Threads

- `butler ingest SOURCE ID --thread KEY` records the event in thread `KEY` (same identifier rules as `SOURCE`). The option can only go at the end; without a value, with another option, or with extra arguments it is the usual usage error.
- `butler inbox` adds ` thread=<KEY>` after the source `ID` of an event with a thread: `e1 pending chat m1 thread=invoice`, before ` failures=` if present.
- The batch key is the thread when the event has one, and the source when it does not. A thread and a source never mix, even if they have the same name: `chat m1 --thread chat` and `chat m2` go in separate batches.

### A thread's sessions

- A thread's session is the last session opened for that thread.
- A batch from a thread **resumes** that session: the run line shows its number (`run s1 e2: ...`), and the request carries the freshly built `system` message, the complete saved transcript, and, at the end, the new `user` message.
- If the saved transcript already has `BUTLER_MAX_SESSION_MESSAGES` messages or more (not counting the `system` message; `40` by default), the batch opens a new session, which becomes the thread's session.
- Events without a thread, `timer` events, and `schedule` events always open a new session.
- The transcript is saved **on commit**, like messages. A failed or interrupted run does not change the transcript of the session it resumed: the next run resumes it exactly as it was.
- A thread's new session counts as the thread's session as soon as its number is reserved: if that first run fails, the thread's next run resumes that same session, still empty.
- The system prompt is never saved: it is built again on every run, with the time and the memory of that moment.
- `BUTLER_MAX_SESSION_MESSAGES` is validated like `BUTLER_MAX_STEPS`: `error: BUTLER_MAX_SESSION_MESSAGES must be a positive integer` and status 2.

## Example

```sh
printf 'Did Ana send the invoice?' | butler ingest chat m1 --thread invoice
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Not yet.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
printf 'Tell me when she does.' | butler ingest chat m2 --thread invoice
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
BUTLER_NOW=2026-11-14T09:30:00Z butler work
model-requests messages 3
```

Expected output:

```text
queued e1
run s1 e1: sent m1
queued e2
run s1 e2: nothing to send
request 3: 6 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nDid Ana send the invoice?"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Not yet.\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Message m1 queued"}
  {"role":"assistant","content":"Done."}
  {"role":"user","content":"[e2] chat m2 at 2026-11-14T09:00:00Z\nTell me when she does."}
```

The second run resumed `s1`: the saved transcript has 4 messages, and the new `user` message is the fifth, after the `system` message.

## Implementation hints

- Store each session's thread (or none) and its transcript. To find a thread's session, just look for the highest-numbered one with that thread.
- When resuming, work on a copy of the transcript and write it only on commit.
- The assistant message is saved exactly as it came from the model; when it is restored, the model receives exactly what it answered.

## How to test locally

Save the example as `/tmp/session.sh` and run `sh harness/run.sh < /tmp/session.sh`. Prefix the second `butler work` with `BUTLER_MAX_SESSION_MESSAGES=4` and check that it opens `s2`. Then run `shipcode test`.

## When a test fails

- `resumes-the-thread-session` shows `run s2`: look up the thread's session before reserving a new one.
- `resumes-the-thread-session` shows 3 messages: restore the complete transcript, including the final answer.
- `threads-batch-separately` puts `e3` together with a thread: events without a thread are grouped by source.
- `budget-starts-a-new-session` resumes `s1` in the second run: compare with “equal to or greater than”.
- `failed-run-keeps-the-transcript` shows the messages of the failed run: save the transcript only on commit.
- `rebuilds-the-system-prompt` shows the old time: do not save the `system` message in the transcript.

## Acceptance criteria

- `--thread` stores the event's thread and shows it in the inbox.
- An event from the same thread resumes its session's transcript.
- Each thread forms its own batch, separate from events without a thread.
- Events without a thread always start a new session.
- On reaching `BUTLER_MAX_SESSION_MESSAGES`, the thread starts another session.
- A failed run does not change the saved transcript.
- When a session is resumed, the system prompt is built again.
- Refuses `--thread` without a value or with an invalid identifier.
- Refuses an invalid `BUTLER_MAX_SESSION_MESSAGES` with status 2.
