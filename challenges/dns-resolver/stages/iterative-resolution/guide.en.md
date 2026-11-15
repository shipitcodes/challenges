## Putting the pieces together

You can build a query, send it, accept only the right datagram, and decode the
answer, compressed names included. Now your program becomes a resolver: given a
name, it finds the answer on its own, starting from the root servers, just as a
recursive resolver does for your machine. Two new commands:

```text
root IP              adds a root server hint (they are tried in order)
resolve NAME TYPE    resolves NAME and prints the result
```

In this stage the tests resolve `A` records. Stage 7 adds the other types and
aliases (CNAME).

## The hierarchy

No server knows every name. The root servers know who runs each top-level
domain (`com.`, `net.`, `org.`…); those servers know who runs each domain under
them, and the domain's servers have the answer. A server that does not have the
answer replies with a **referral**: NS records in the authority section naming
the servers of a zone closer to the name, and usually their addresses in the
additional section, called **glue**
([RFC 1034 §5.3.3](https://www.rfc-editor.org/rfc/rfc1034#section-5.3.3 "The resolver algorithm: ask the best servers you know, follow referrals, stop at an answer or an error")).

```mermaid
---
title: Resolving www.example.com A
---
sequenceDiagram
  participant P as Your resolver
  participant R as Root 198.41.0.4
  participant T as a.gtld-servers.net 192.0.2.30
  participant E as ns1.example.com 198.51.100.10
  P->>R: www.example.com A?
  R-->>P: referral to com. with glue 192.0.2.30
  P->>T: www.example.com A?
  T-->>P: referral to example.com. with glue 198.51.100.10
  P->>E: www.example.com A?
  E-->>P: answer, www.example.com. A 203.0.113.80
```

Your resolver always asks the **same question** (the name and type you are
resolving); what changes is who it asks.

## Output

```text
root 198.41.0.4
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 300 IN A 203.0.113.80
```

- First a status line: `;; <name> IN <TYPE>: <STATUS>`. The name is the one you
  received, with a final dot added if it did not have one.
- Then, only when there is an answer, the records, in the same format as
  `decode` and in the order they arrived, with their TTL as received.
- `<STATUS>` is one of `NOERROR`, `NXDOMAIN` or `SERVFAIL`. A name that exists but
  has no records of that type prints just `;; mail.example.com. IN A: NOERROR`.

`resolve` with an invalid name or type is an error, just like `query`. So is
`resolve` without any `root` line before it.

## The algorithm, exactly

The tests let you contact servers in any order as long as the result is the one
described here. This order is the simplest and is the one the scenarios assume.

**1. Sending.** Each query is built like `query` (flags 0, one question) with a
new ID; use a [random](ref:random-id "Get an unpredictable 16-bit number") one,
the first defence against forged answers. Send it to one address and wait as in
`ask`: up to 1 second, ignoring invalid datagrams. Do not retry the same server.

**2. Is the answer usable?** It is not when no valid datagram arrives within the
second, it has TC=1 (truncated; this resolver does not use TCP, see
[RFC 7766](https://www.rfc-editor.org/rfc/rfc7766 "A truncated UDP answer is normally retried over TCP")),
its RCODE is something other than NOERROR or NXDOMAIN (SERVFAIL, REFUSED…), or it
fails to decode. Then try the next address of the current list. If none is left,
the result is `SERVFAIL`.

**3. Classify the usable answer**, for the name you are resolving:

1. The answer section has records with that owner (ignoring case) and of the
   requested type: that is the answer, `NOERROR`.
2. RCODE is NXDOMAIN: the name does not exist, `NXDOMAIN`.
3. The authority section has NS records: it is a referral; go to step 4.
4. Otherwise the name exists without records of that type: `NOERROR` with no
   records.

**4. Following a referral.** Build the new list of addresses: for each NS record
of authority, in order, every A record of additional whose owner equals that NS
target (ignoring case), in order. Ignore additional records that do not belong
to a listed server. If the list ends up empty (a _glueless_ delegation), look up
the address of the first NS target with a complete `resolve` of its A record from
the root; if it gives no address, try the next target. If no target yields an
address, the result is `SERVFAIL`. With the new list, go back to step 1.

**5. Limit.** One `resolve` sends at most 30 queries, counting the address lookups
of step 4. When it reaches the limit without an answer, the result is `SERVFAIL`.
That stops loops between servers that refer to each other.

The first query goes to the `root` addresses, in the order they were given.

## Without glue

When `example.org.` is delegated to `ns.example.net.` and the referral brings no
address, your resolver interrupts the search, resolves `ns.example.net A` (root,
`net.`, `example.net.`) and resumes with that address:

```mermaid
---
title: A glueless delegation
---
flowchart TD
  a["www.example.org A: root refers to org."] --> b["org. refers to ns.example.net, no glue"]
  b --> c["resolve ns.example.net A from the root"]
  c --> d["ns.example.net is 198.51.100.21"]
  d --> e["ask 198.51.100.21: www.example.org A 203.0.113.90"]
```

## Reading the scenarios

Each test declares the servers and their scripts. The `#` lines summarise every
reply in compact notation, for example:

```text
# server 192.0.2.30 (a.gtld-servers.net)
# www.example.com. A -> referral: example.com. NS ns1.example.com., ns2.example.com.; glue ns1.example.com. 198.51.100.10, ns2.example.com. 198.51.100.11
# server 198.51.100.10 (ns1.example.com)
# www.example.com. A -> no reply
```

`no reply` means the server keeps quiet: your resolver has to give up after one
second and move to the next address. Some scenarios include a decoy server: if
your resolver reaches it, it gets a wrong address and the test fails.

## How to approach it

1. Reuse your `decode` structure: you need RCODE, the flags, and the three lists
   of records with their parsed NS targets and A addresses.
2. Write `query_list(addresses, name, type)` that goes through the list and
   returns the first usable answer, or nothing.
3. Write `resolve(name, type)` as a loop: start with the root addresses,
   classify, and on a referral replace the list. For glueless delegations, call
   `resolve` recursively.
4. Keep the 30-query counter shared across those recursive calls.
5. Compare names ignoring case, but print them as they arrived.
6. For the ID: Go and Python ship a random generator; Rust's standard library does
   not, so mix the nanoseconds of the clock or hash a value with `RandomState`. Any
   unpredictable 16-bit value is enough here.

When it works, try the real network:
`printf 'root 198.41.0.4\nresolve example.com A\n' | <your program>`. Some real
answers come back truncated or have IPv6-only glue; that is outside this project.

## How to test locally

```sh
./.shipcode/harness ./.shipcode/app < scenario.txt               # Go and Rust
python3 harness/run.py python3 main.py < scenario.txt             # Python
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < scenario.txt
```

The trace shows which servers you reached and in what order.

## Debugging

- Everything ends in `SERVFAIL` and the trace shows only the root: you keep asking
  the root after the referral; replace the list with the glue addresses.
- `harness: … ignoró una consulta inesperada`: you changed the question along the
  way (you asked for `example.com` instead of the full name), or you sent RD=1.
- The silent-server test fails by timeout: you wait more than one second, or you
  retry the same server.
- The decoy test prints `203.0.113.66`: you took the first A in additional
  without checking that it belongs to an NS target, or you accepted the forged
  referral.
- The glue test with `NS1.Example.COM.` ends in `SERVFAIL`: compare names
  ignoring case.
- The referral-loop test hangs: you are missing the 30-query limit, or you reset
  it during the glueless lookup.

## Acceptance criteria

- Root, TLD and authoritative server, using glue.
- Several addresses are printed in the order received.
- Without glue, first resolves the address of the name server.
- An authoritative NXDOMAIN ends the lookup.
- A name without records of the type is NOERROR with no records.
- The root can answer NXDOMAIN for a TLD that does not exist.
- SERVFAIL from one server moves on to the next one.
- A server that does not answer within 1 second is skipped.
- A truncated reply (TC) is not used; the next server is tried.
- When every server of the zone fails, the result is SERVFAIL.
- A referral with the wrong ID is ignored.
- If the first root hint refuses, the next one is used.
- Glue is matched to NS names ignoring case; other addresses are ignored.
- A referral loop ends with SERVFAIL instead of running forever.
- Two lookups in the same session.
- `resolve` without any `root` line is an error.
