## Delivering results, not steps

A background agent does not stream its reasoning step by step: the person sees **results**. So far those results pile up in the outbox. The last piece is the **dispatcher**: the process that delivers them, just as the worker handles the inbox.

A `send` tool that called a chat service directly would be enough for a prototype. The formal outbox exists for what happens when the service fails:

- **Retries with backoff:** if the service answers 503, retrying in the same second only makes things worse. You wait longer each time.
- **Idempotency:** if the connection drops after the service received the message, you do not know whether it arrived. You retry with the same **idempotency key**, and the service discards the duplicate.
- **Order:** if the first message fails and the second goes through, the person reads them in the wrong order. After a temporary failure, the dispatcher waits.
- **Pacing:** too many messages are noise. The article recommends starting quiet and earning attention: a limit on deliveries per hour.

## The `butler dispatch` contract

It takes no arguments. It validates the environment in this order:

- `BUTLER_MAX_MESSAGES_PER_HOUR` (`10` by default) and `BUTLER_MAX_ATTEMPTS` (`3` by default) are positive integers; otherwise, `error: <VARIABLE> must be a positive integer` and status 2.
- `BUTLER_NOW` as always.
- `BUTLER_SERVICE_URL` cannot be unset or empty: `error: BUTLER_SERVICE_URL is not set` and status 2.

Then it goes through the outbox's `pending` messages in order of number. For each one:

1. If it has a retry scheduled for later than the current time, print `waiting <id> until <time>` and **stop**: the later messages wait so they do not get out of order.
2. If the messages delivered in the last hour (with a delivery time later than the current time minus 3600 seconds) already number `BUTLER_MAX_MESSAGES_PER_HOUR`, print `paced: <n> messages delivered in the last hour` and stop.
3. Send `POST {BUTLER_SERVICE_URL}/messages` with `Content-Type: application/json`, the header `Idempotency-Key: <id>`, and the body `{"id": "<id>", "text": "<text>"}`.
4. Depending on the result:

| Result                                                  | What it does                                                                                                                            | Prints                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 2xx                                                     | Status `delivered`, stores the delivery time, and continues                                                                             | `delivered m1`                                            |
| 429, 5xx, failed connection, or closed with no response | Adds a failure. If it reached `BUTLER_MAX_ATTEMPTS`, it becomes `failed` and continues; otherwise, it schedules the retry and **stops** | `failed m1 (HTTP 503)` or `retry m1 at <time> (HTTP 503)` |
| Any other status                                        | Status `failed` with no retry or failure, and continues                                                                                 | `failed m1 (HTTP 400)`                                    |

The cause is `HTTP <status>`, or `unreachable` if there was no response. The retry is scheduled at the current time plus `30 · 2^(failures − 1)` seconds: 30, 60, 120... `butler dispatch` exits with 0 even if there are delivery failures: delivering is its job, not a usage error. With no pending messages it prints nothing.

Approval requests are outbox messages too: they are delivered the same way, in their turn.

### The complete `butler outbox`

Each line is `<id> <status>`, followed by ` failures=<n>` if the message has failures, by ` retry=<time>` if it is `pending` with a scheduled retry, and by the text:

```text
m1 pending failures=1 retry=2026-11-14T09:00:30Z "Good morning!"
m2 delivered "Dentist at 17:00."
m3 failed failures=3 "Call Ana."
```

## Example

```sh
printf 'Hi' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Good morning!\"}"}},{"id":"c2","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Dentist at 17:00.\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
service-reply 503 <<'JSON'
{}
JSON
butler dispatch
butler outbox
BUTLER_NOW=2026-11-14T09:00:29Z butler dispatch
BUTLER_NOW=2026-11-14T09:00:30Z butler dispatch
service-requests
```

Expected output:

```text
queued e1
run s1 e1: sent m1 m2
retry m1 at 2026-11-14T09:00:30Z (HTTP 503)
m1 pending failures=1 retry=2026-11-14T09:00:30Z "Good morning!"
m2 pending "Dentist at 17:00."
waiting m1 until 2026-11-14T09:00:30Z
delivered m1
delivered m2
request 1: POST /messages
  content-type: application/json
  idempotency-key: m1
  body: {"id":"m1","text":"Good morning!"}
request 2: POST /messages
  content-type: application/json
  idempotency-key: m1
  body: {"id":"m1","text":"Good morning!"}
request 3: POST /messages
  content-type: application/json
  idempotency-key: m2
  body: {"id":"m2","text":"Dentist at 17:00."}
```

The 503 stopped the first dispatch before `m2`. At 09:00:29 the retry was not due yet; at 09:00:30 both were delivered, in order. Both requests for `m1` carry the same key.

## Implementation hints

- Save each message as soon as its status changes: if the dispatcher dies halfway, the ones already delivered are not sent again.
- Count the deliveries of the last hour once at the start and add the ones you make in this pass.
- Reuse the JSON `POST` function from `send_email`, adding the idempotency header.

## How to test locally

Save the example as `/tmp/dispatch.sh` and run `sh harness/run.sh < /tmp/dispatch.sh`. Also try `service-reply 400` and `BUTLER_MAX_MESSAGES_PER_HOUR=1`. Then run `shipcode test`: with this stage green, your agent has all five pieces.

## Try it with a real model

With every test green, you can use `butler` with OpenRouter (each request spends your account's credits) and a delivery service of your own, for example a Slack webhook behind a small adapter that accepts `POST /messages`:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
alias butler='python3 /path/to/your/project/main.py'
printf 'Remind me to call Ana tomorrow at 10' | butler ingest chat m1
butler work && butler outbox
```

In TypeScript the alias is `node /path/to/your/project/src/index.ts`. To make it work on its own, schedule it with `cron`: `butler tick; butler work; butler dispatch` every minute. The lock keeps two workers from overlapping.

Ideas to keep going: compacting long sessions with a summary written by the model, a periodic review that cleans up the memory (what the article calls _dreaming_), a proxy that adds the email credentials so the agent never holds them, or evaluating how many messages are too many.

## When a test fails

- `retries-with-backoff` delivers `m2` in the first dispatch: after a temporary failure, stop.
- `doubles-the-wait` shows 30 seconds on the third retry: the wait doubles with each failure.
- `same-key-after-a-dropped-connection` shows `(none)`: send `Idempotency-Key` on every attempt.
- `permanent-errors-fail-the-row` leaves `m1` pending: a 400 is not retried.
- `paces-deliveries` delivers `m3` at 09:59:59: count the deliveries with a time later than “now minus one hour”.
- `requires-the-service-url` shows requests: validate the environment before sending anything.

## Acceptance criteria

- Delivers the pending messages in order with their idempotency key.
- On a 503, retries later according to the clock and keeps the order.
- Each retry waits twice as long: 30, 60, and 120 seconds.
- After a dropped connection, retries with the same key.
- A 400 marks the message as failed and moves on to the next one.
- After `BUTLER_MAX_ATTEMPTS` failures, the message ends up failed.
- A 429 is retried like a temporary error.
- Delivers no more than `BUTLER_MAX_MESSAGES_PER_HOUR` messages per hour.
- Also delivers approval requests.
- Without `BUTLER_SERVICE_URL`, exits with status 2 without delivering anything.
- With no pending messages, prints nothing and makes no requests.
