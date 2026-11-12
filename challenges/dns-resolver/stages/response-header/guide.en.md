## Reading what comes back

You can already build a query and get bytes back with `ask`. Now you start
reading those bytes. This stage adds two things:

1. `decode HEX`, which prints the header of a message the way `dig` does. The
   next stages extend it to the full message.
2. Stricter `ask`: it only accepts the datagram that really answers your query.

## The `decode` command

`decode HEX` receives a whole DNS message in hexadecimal (upper or lower case,
an even number of digits, at least 12 bytes) and prints two header lines:

```text
decode 123481800000000000000000
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr rd ra; QUERY: 0, ANSWER: 0, AUTHORITY: 0, ADDITIONAL: 0
```

The format, exactly:

```text
;; ->>HEADER<<- opcode: <OPCODE>, status: <RCODE>, id: <ID>
;; flags:<flags>; QUERY: <QDCOUNT>, ANSWER: <ANCOUNT>, AUTHORITY: <NSCOUNT>, ADDITIONAL: <ARCOUNT>
```

- `<ID>` and the counters in decimal.
- `<flags>`: for each set flag, a space and its name, always in the order
  `qr aa tc rd ra`. With no flags nothing is left between `flags:` and `;`, as in
  `;; flags:; QUERY: 0, …`.
- The three Z bits (6, 5 and 4) are never printed, even when set.
- OPCODE names: 0 `QUERY`, 1 `IQUERY`, 2 `STATUS`, 4 `NOTIFY`, 5 `UPDATE`.
  Any other value prints as `OPCODE<n>`, for example `OPCODE3`.
- RCODE names: 0 `NOERROR`, 1 `FORMERR`, 2 `SERVFAIL`, 3 `NXDOMAIN`, 4 `NOTIMP`,
  5 `REFUSED`, 6 `YXDOMAIN`, 7 `YXRRSET`, 8 `NXRRSET`, 9 `NOTAUTH`, 10 `NOTZONE`.
  From 11 to 15 it prints `RCODE<n>`, for example `RCODE15`
  ([IANA registry](https://www.iana.org/assignments/dns-parameters/dns-parameters.xhtml#dns-parameters-6 "Official list of DNS response codes")).

These are the same lines `dig` prints, so you can compare your output with a
real tool. Errors: an odd number of digits, a character that is not hexadecimal,
or fewer than 12 bytes.

In this stage the tests decode messages with all counters at zero, which consist
of the header alone. Stage 4 teaches you to read the sections that follow; do
not worry about them yet.

Extracting a field is shifting and masking the flags word `f`:

```text
qr     = (f >> 15) & 1
opcode = (f >> 11) & 0xf
rcode  =  f        & 0xf
```

## Not every datagram is your answer

UDP gives no guarantees: a stale datagram, one from someone trying to slip you a
fake answer, or plain garbage can arrive before your answer. That is why a
resolver [checks](https://www.rfc-editor.org/rfc/rfc5452#section-9.1 "RFC 5452: a resolver must only accept answers that match its query, and ID matching is the first defence")
every datagram before believing it.

From this stage on, `ask` **ignores** and keeps waiting when a datagram:

- is shorter than 12 bytes (it does not even have a header);
- has an ID different from the one you sent;
- has QR=0 (it is a query, not an answer).

The 1-second limit counts from the moment you sent, not from the last ignored
datagram. If it runs out without a valid datagram, `ask` fails just as when
nothing arrives.

In the tests, the server sends a bad datagram first and the good one right after:

```text
# www.example.com. A -> datagram with ID 0xbeef (not the query's ID) | then answer: www.example.com. A 203.0.113.80
@query 0000000100000000000003777777076578616d706c6503636f6d0000010001
@reply-raw beef8400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
@reply 00008400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
ask 198.51.100.10 4660 www.example.com A
```

`@reply-raw` is sent as is, without copying your ID. Your `ask` must print only
the second datagram, the one with ID `1234`.

## How to approach it

1. Write a function that turns hex into bytes and
   [validates it](ref:parse-hex "Turn pairs of hex digits into bytes and reject anything else").
2. Read the six header fields as 16-bit big-endian numbers.
3. Keep the name tables in one place: stage 4 reuses them.
4. In `ask`, compute the deadline once (send time + 1 second) and, in a loop,
   receive with the remaining time; discard what does not pass the three checks.

## Debugging

- `opcode: QUERY` for every message: you shifted by 11 but did not mask, or
  masked before shifting.
- `flags: qr rd ra ad cd` or other names: only the five flags of the list are
  printed; bits 5 and 4 belong to Z.
- `flags: ;` with a space: with no flags, `;` goes right after `flags:`.
- The wrong-ID test prints the `beef…` datagram: you accept the first datagram
  without checking it.
- The test with only invalid datagrams takes far longer than a second: you reset
  the deadline after each ignored datagram.

## Acceptance criteria

- Response with QR, RD and RA and status NOERROR.
- A query with no flags prints the empty list.
- Authoritative NXDOMAIN response.
- Names of RCODEs 1, 2, 4 and 5.
- RCODE 9 is NOTAUTH and RCODE 15 has no name.
- OPCODE names, and the number for unnamed ones.
- The TC flag appears in the flag list.
- The three Z bits are not printed.
- Uppercase hexadecimal input is accepted.
- A packet shorter than 12 bytes, an odd number of hex digits, and characters
  that are not hexadecimal are rejected.
- `ask` ignores a datagram whose ID does not match.
- `ask` ignores a datagram with QR=0.
- `ask` ignores a datagram shorter than 12 bytes.
- `ask` fails when only invalid datagrams arrive.
