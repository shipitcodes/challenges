## Asking without waiting around

Blocking is easy; the hard part is **asking**. An interactive agent can stop and wait for you to answer, but a background agent cannot: nobody is watching, and a process that waits hours for a person ties up the worker and the inbox.

The article solves this with the **deferred call**: when a tool needs approval, the run ends at that point with the session saved in the middle of the call, and the request travels to the person through the outbox. When the person answers, their answer enters the inbox as just another event, and a new run resumes the session exactly where it left off. Meanwhile, the worker keeps handling other events.

```mermaid
---
title: A deferred call
---
sequenceDiagram
  participant W as butler work
  participant O as Outbox
  participant P as The person
  participant I as Inbox
  W->>W: send_email with mode ask
  W->>O: approval a1: send_email {...}
  Note over W: the run ends, the session stays in the middle of the call
  P->>I: butler approve a1 allow
  W->>I: takes the approval a1 event
  W->>W: resumes the session, runs send_email, and continues the loop
```

## The contract

### Deferring a call

When a valid call has the `ask` mode (the default mode of `send_email`, or whatever `policy.json` assigns to any tool):

1. The earlier calls of the same assistant message have already run and have their `tool` message. The deferred call and the later ones do **not** run and get no result yet.
2. The run ends without another request to the model, and **commits** as if it had finished successfully: the messages it already sent, the follow-ups, and the transcript up to that point. The session is left **waiting** for the approval, remembering the deferred call and the later ones.
3. The approval `a1`, `a2`... is created and, in the outbox, a message for the person with the text `approval <id>: <tool> <arguments>`, where `arguments` is the exact string the model sent.
4. The event becomes `done`, and the run line ends in `waiting for approval <id>`. If it also sent messages: `run s1 e1: sent m1, waiting for approval a1`.

### `butler approve ID allow|deny`

- Any other form: `error: usage: butler approve ID allow|deny` and status 2.
- If no approval with that id exists: `error: unknown approval: <ID>` and status 1.
- If it exists, record an event with source `approval`, id `ID`, and body `allow` or `deny`, with the usual deduplication: print `queued <event>`, or `duplicate <event>` if there was already a decision, even if the new one is different. The first decision is the one that counts.

### Resuming the session

An `approval` event is always handled **alone**, never in a batch. Its run:

1. Resumes the approval's session (the line shows its number) without adding any `user` message.
2. Appends the `tool` message of the deferred call: with `allow`, it runs the tool without checking the policy again; with `deny`, the result is `error: the person denied this call`.
3. Runs the later calls in order, each one with its own policy: one of them could be deferred again.
4. If nothing was left waiting, it carries on with the usual loop: request to the model, tools, final answer.

A call deferred in response number `BUTLER_MAX_STEPS` leaves the run waiting; it does not make it fail. However, if an approval's run reaches the step limit, it fails like any other run and also **closes** its session: the session stops waiting and the thread's next events open a new session, because the transcript was left with a call that has no result. A model error, as always, returns the `approval` event to pending so it is retried.

While a session is waiting, the events of **its thread** stay pending: the worker skips them and handles the rest. When the decision arrives, the approval's run goes first, and then the thread's events resume the same session.

### Reserved sources

Now that `timer`, `schedule`, and `approval` have a meaning of their own, `butler ingest` refuses them: `error: source <source> is reserved` and status 2. Only `butler tick` and `butler approve` record those events; a webhook cannot pass itself off as an approval.

## Example

```sh
printf 'Ask Ana for the invoice' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_email","arguments":"{\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"}}]}}]}
JSON
butler work
butler outbox
butler approve a1 allow
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
model-requests messages 2
```

Expected output:

```text
queued e1
run s1 e1: waiting for approval a1
m1 pending "approval a1: send_email {\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"
queued e2
run s1 e2: nothing to send
request 2: 4 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nAsk Ana for the invoice"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_email","arguments":"{\"to\":\"ana@example.com\",\"subject\":\"Invoice\",\"body\":\"Hi Ana, could you send the invoice?\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Email sent to ana@example.com"}
```

The first run made a single request. The second one resumed `s1`, sent the email, and continued: its request carries the saved transcript plus the result.

## Implementation hints

- Represent “defer” as a special outcome of the function that runs tools (an exception of your own or a distinct value), so the loop knows it must stop.
- Store the deferred call and the list of later ones in the session; store in the approval which session it belongs to.
- When choosing the next batch, skip the events of a thread whose session is waiting, but never the `approval` events.

## How to test locally

Save the example as `/tmp/approve.sh` and run `sh harness/run.sh < /tmp/approve.sh`. Change `allow` to `deny` and check the tool result in `model-requests messages 2`. Then run `shipcode test`.

## When a test fails

- `defers-by-default` shows a request to the service: with `ask`, the tool does not run until the decision.
- `defers-by-default` shows request 2: the run ends as soon as it defers a call.
- `approve-allows-and-resumes` shows `run s2`: the `approval` event resumes the approval's session.
- `later-calls-wait-for-the-decision` runs `Done asking.` before the decision: the later calls wait too.
- `waiting-thread-holds-events` handles `e2` before the approval: skip the events of the waiting thread.
- `reserves-internal-sources` accepts `approval`: refuse the reserved sources in `ingest`.

## Acceptance criteria

- Without a policy, `send_email` leaves the run waiting for approval.
- On approval, resumes the session, runs the call, and continues.
- On denial, the model gets an error and the session continues.
- The decision is recorded once: repeating it is a duplicate.
- Refuses unknown approvals (status 1) and invalid decisions (status 2).
- Earlier calls run and later calls wait for the decision.
- While it waits, the events of its thread stay pending.
- `ask` works with any tool.
- If the approval's run fails, the session closes and the thread starts another.
- `ingest` refuses the reserved sources `timer`, `schedule`, and `approval`.
