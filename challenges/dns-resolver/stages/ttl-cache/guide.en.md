## Asking only once

Your resolver walks the hierarchy for every name and every type, and follows
aliases. But each `resolve` repeats the whole walk, even when you asked the same
thing a moment ago. Real resolvers keep answers for as long as their **TTL**
allows: that is what makes DNS fast and keeps the root servers from collapsing.
In this stage you add that cache.

## A simulated clock

Waiting 300 real seconds in a test is not an option, and real time would make the
results depend on how fast the machine is. That is why the session carries its
own clock:

```text
now SECONDS
```

- The clock starts at 0 when the session starts.
- `now 100` moves it to second 100. It prints nothing.
- It may stay the same or move forward, never backward: `now 50` after `now 100`
  is an error. The value is a whole number of decimal digits (`-5` or `1.5` are
  errors).
- Real time does not count: the one-second waits for a server do not move the
  clock.

## What gets cached

Every time `resolve` gets an answer from the network, store each set of records
it used, under its owner name and type
([an RRset](https://www.rfc-editor.org/rfc/rfc2181#section-5 "RFC 2181 §5: records with the same owner, class and type form a set that shares one TTL")):

- the final records, under (name, requested type);
- each CNAME of the chain, under (its owner, CNAME).

That includes the A records you looked up for a name server without glue.
Referrals, glue, and negative answers (`NXDOMAIN`, `NOERROR` with no records) are
**not** cached, nor are `SERVFAIL` results: a lookup that misses the cache always
starts at the root. A new answer for the same name and type replaces the previous
entry. Compare names ignoring case.

## When an entry expires

An entry stored at second `t` from records with TTL `ttl` expires at `t + ttl`.
If the records in the set had different TTLs, use the smallest one.

- It can be used while `now < t + ttl`.
- **At exactly `t + ttl` it has expired**: at that moment you must ask again.
- A record with TTL 0 is never served from the cache.

When an answer comes from the cache, each record prints with its **remaining
TTL**: `t + ttl - now`. It is the same thing `dig` shows when it asks a
recursive resolver twice.

```text
root 198.41.0.4
resolve www.example.com A
now 100
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 300 IN A 203.0.113.80
;; www.example.com. IN A: NOERROR
www.example.com. 200 IN A 203.0.113.80
```

```chart
type: line
title: TTL printed for www.example.com A, stored at second 0 with TTL 300
unit: seconds
now 0: 300
now 100: 200
now 299: 1
now 300: 300
now 350: 250
```

At second 300 the entry expires: your resolver asks again, prints the new answer
with its full TTL, and stores it at 300, so at 350 it shows 250.

## Following an alias through the cache

Check the cache every time the current name changes, before going to the network:

1. Is there a live entry for (current name, requested type)? Add its records with
   their remaining TTL. Done.
2. If the type is not CNAME, is there a live entry for (current name, CNAME)? Add
   it, move to its target (it counts toward the 8-CNAME limit), and go back to 1.
3. Otherwise resolve the current name over the network, from the root, as in
   stages 6 and 7.

That way an alias and its target expire separately. With
`www.example.com CNAME web.example.com` (TTL 3600) and `web.example.com A`
(TTL 60), at second 60 the CNAME still comes from the cache (3540) but the A
record is asked for again:

```text
;; www.example.com. IN A: NOERROR
www.example.com. 3540 IN CNAME web.example.com.
web.example.com. 60 IN A 203.0.113.81
```

The status line does not change: whether the answer came from the cache shows
only in the TTLs.

## How the tests notice a new query

In these scenarios a server can have two replies for the same question:

```text
# www.example.com. A [1st query] -> answer: www.example.com. A 203.0.113.80
# www.example.com. A [query 2 and later] -> answer: www.example.com. A 203.0.113.81
```

The harness uses the first reply for the first query and the second from then on.
If your resolver asks again when it should not, the output shows `203.0.113.81`
and a full TTL; if it does not ask when it should, the old address and a stale
TTL remain.

## How to approach it

1. Add the clock to your session state and the `now` command.
2. Keep a [map](ref:hash-map "Associative table from a key to a value") from
   (lowercase name, type) to (expiration second, list of records).
3. Store at the same point where your resolver accepts an answer or follows a
   CNAME, and look up at the start of every pass through the chain.
4. Print `expiration - now` as the TTL of cached records and the received TTL of
   the fresh ones.

## Debugging

- At `now 300` you print `0` as the TTL: at the boundary the entry has expired;
  compare with `<`, not `<=`.
- The TTL-0 test shows the same address twice: never serve a TTL-0 record from
  the cache, not even in the same second.
- The alias test asks for `www.example.com` again at second 60: look up the CNAME
  in the cache before going to the network, and look up the target separately.
- The NXDOMAIN test does not show the new address: you are caching negative
  answers.
- After an error with `now`, stdout is missing earlier lines: print before
  exiting.

## Acceptance criteria

- A cached answer is reused with its remaining TTL.
- At exactly insertion time + TTL the entry has expired.
- One second before expiring, the entry is reused with TTL 1.
- A record with TTL 0 is never served from the cache.
- The alias and its target expire separately.
- A cached A record does not answer an AAAA lookup.
- An NXDOMAIN answer is not cached.
- Each cached name expires according to its own TTL.
- `now` cannot move the clock backwards.
- `now` only accepts a whole, non-negative number of seconds.
