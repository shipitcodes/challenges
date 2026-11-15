## Not repeating yourself

An assistant that tells you three times that you have the dentist at 17:00 stops being useful. Every run starts with no recollection, so the agent does not know what it told you in the previous one. The article proposes storing **past messages** as one more kind of memory: what the person has already been told, loaded on every run.

You do not need a new file: the outbox is already the record of what the agent decided to tell the person. In this stage the worker loads the latest messages from the outbox into the system prompt.

## The contract

- `BUTLER_RECENT_MESSAGES` says how many messages to load. If it is unset or empty, it is `5`. It must consist only of digits; `0` is valid and disables the section. Any other value: `error: BUTLER_RECENT_MESSAGES must be a non-negative integer`, status 2, and no requests.
- When you build the system prompt, take the last `N` messages from the outbox, by number, whatever their status. If there are any, append at the end, after the memory sections, a blank line and the section:

  ```text
  ## Already told the person
  - 2026-11-14T09:00:00Z "Dentist at 17:00."
  - 2026-11-14T09:05:00Z "Ana sent the invoice."
  ```

- Each line is `- <time> <text>`, from oldest to newest. The time is that of the run that committed the message (store it in the outbox when you commit), and the text is a JSON string, just like in `butler outbox`.
- The prompt is built **once, when the run starts**: the messages the current run sends do not appear in its own requests, only in the next run.

## Example

```sh
printf 'Hi' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
printf 'Anything else?' | butler ingest chat m2
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
BUTLER_NOW=2026-11-14T09:10:00Z butler work
model-requests system 3
```

Expected output:

```text
queued e1
run s1 e1: sent m1
queued e2
run s2 e2: nothing to send
request 3: system prompt
  You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
  Current time: 2026-11-14T09:10:00Z

  ## Already told the person
  - 2026-11-14T09:00:00Z "Dentist at 17:00."
```

`model-requests system N` shows the system prompt with two spaces at the start of each non-empty line; your prompt does not have those spaces.

## Implementation hints

- If each outbox message stores the time it was committed, the section is a list of the last `N` records: you do not need any extra file.
- Watch out for an `N` larger than the number of messages: take the ones there are.
- Escape the text with your JSON encoder: a message with quotes or newlines must take up a single line of the section.

## How to test locally

Save the example as `/tmp/recent.sh` and run `sh harness/run.sh < /tmp/recent.sh`. Prefix the second `butler work` with `BUTLER_RECENT_MESSAGES=0` and check that the section disappears. Then run `shipcode test`.

## When a test fails

- `lists-messages-already-sent` shows the time of the second run: store the time at which each message was committed.
- `keeps-only-the-last-n` shows `one`: take the last `N`, not the first.
- `comes-after-memory` shows the section before the index: it goes at the end of the prompt.
- `built-once-per-run` shows the section in request 2: do not rebuild the prompt between requests of the same run.
- `zero-disables-the-section` shows an empty heading: with `0` or with no messages, omit the whole section.

## Acceptance criteria

- Loads the messages already sent into the system prompt.
- With `BUTLER_RECENT_MESSAGES=2`, shows only the two most recent.
- By default, shows the five most recent messages.
- With `BUTLER_RECENT_MESSAGES=0`, there is no section.
- The section comes after the memory and escapes the text as JSON.
- The prompt is built once per run: it does not change between the run's requests.
- Refuses an invalid `BUTLER_RECENT_MESSAGES` with status 2.
