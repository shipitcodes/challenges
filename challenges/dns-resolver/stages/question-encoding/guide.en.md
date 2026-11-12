## From header to query

You can already encode a header. A query adds one **question**: the name you ask
about, the record type, and the class. In this stage you build complete queries
and, for the first time, exchange them with a server over UDP.

Three new commands:

```text
query ID NAME TYPE          prints the query as hex
route IP HOST:PORT          says where the server with address IP listens
ask SERVER ID NAME TYPE     sends the query to SERVER and prints the reply as hex
```

## Names on the wire

A domain name travels as a sequence of
[labels](https://www.rfc-editor.org/rfc/rfc1035#section-3.1 "RFC 1035 §3.1: a name is a sequence of length-prefixed labels ending in the zero-length root label"):
one byte with the label's length, then its bytes, and a final `00` byte, which
is the empty label of the root. There are no dots on the wire.

```text
www.example.com  ->  03 77 77 77  07 65 78 61 6d 70 6c 65  03 63 6f 6d  00
                     3  w  w  w   7  e  x  a  m  p  l  e   3  c  o  m   root
```

Rules for `NAME` in your commands:

- `.` alone is the root name, encoded as a single `00`.
- Otherwise, labels separated by dots, with an optional final dot:
  `example.com` and `example.com.` produce the same bytes.
- Each label has 1 to 63 characters, only letters, digits, `-` and `_`.
- Keep the letters exactly as written: `WWW.Example.COM` is sent with those
  capitals. DNS compares names ignoring case, but the bytes are yours.
- The encoded name, including the final `00`, is at most 255 bytes
  ([size limits](https://www.rfc-editor.org/rfc/rfc1035#section-2.3.4 "RFC 1035 §2.3.4: labels up to 63 bytes, names up to 255 bytes")).

Anything else (an empty label as in `www..example.com`, a 64-byte label, a `!`)
is an error.

## The question

After the name come two 16-bit big-endian numbers
([§4.1.2](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.2 "RFC 1035 §4.1.2: QNAME, QTYPE and QCLASS")):
QTYPE, the record type, and QCLASS, always `1` (IN, Internet).

```text
A 1    NS 2    CNAME 5    MX 15    TXT 16    AAAA 28
```

`TYPE` is written in uppercase and must be one of these six; any other
(`SOA`, `a`, `ANY`) is an error.

## The `query` command

`query ID NAME TYPE` prints the whole message your resolver will send:

- header with that ID, flags `0000` and QDCOUNT 1, the other counters 0;
- the question.

The flags are zero on purpose: your resolver is **iterative**, it asks each
server directly and does not request recursion (RD=0).

```text
query 4660 www.example.com A
```

```text
12340000000100000000000003777777076578616d706c6503636f6d0000010001
```

Read it as `1234` (ID) `0000` (flags) `0001 0000 0000 0000` (counters),
the name, `0001` (A) and `0001` (IN).

## UDP and the fake servers

DNS normally travels over [UDP](https://www.rfc-editor.org/rfc/rfc768 "RFC 768: a datagram is sent on its own, with no connection, no ordering and no delivery guarantee"),
port 53: you send a datagram with the query and the answer arrives as another
datagram, or never.

The tests do not touch the Internet. The harness reads lines starting with `@`
from the test input and starts a fake server for each `@server`, on `127.0.0.1`
with a free port. Each server answers from a script:

```text
# server 198.51.100.10 (ns1.example.com)
@server 198.51.100.10
# www.example.com. A -> answer: www.example.com. A 203.0.113.80
@query 0000000100000000000003777777076578616d706c6503636f6d0000010001
@reply 00008400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
ask 198.51.100.10 4660 www.example.com A
```

- `@query` lists the bytes the server expects, **from the third byte on** (all
  but the ID). If your datagram differs in a single byte, the server ignores it
  and the harness reports on stderr what it received.
- `@reply` is the answer. The harness copies your ID into its first two bytes.
- `#` lines describe each scripted reply in compact technical notation
  (`answer`, `referral`, `no reply`…); your program never sees them (and ignores
  them anyway).

Before your session the harness adds one line per server, so your program
actually receives:

```text
route 198.51.100.10 127.0.0.1:41873
ask 198.51.100.10 4660 www.example.com A
```

The port changes on every run. `route IP HOST:PORT` prints nothing: it just
records that datagrams for `IP` go to `HOST:PORT`. With no route for an IP, use
that IP and port 53, as on the real network. `IP`, `HOST` and `SERVER` are IPv4
addresses in dotted decimal; `PORT` goes from 1 to 65535.

```mermaid
---
title: An ask exchange in the tests
---
sequenceDiagram
  participant H as Harness
  participant P as Your program
  participant S as Fake server 198.51.100.10
  H->>P: route lines, then the ask line
  P->>S: UDP datagram: the query bytes
  S-->>P: UDP datagram: the scripted reply with your ID
  P->>H: reply bytes as hex on stdout
```

## The `ask` command

`ask SERVER ID NAME TYPE` builds exactly the same bytes as `query`, sends them in
a single datagram to `SERVER` (through its route), waits for the reply, and
prints it as lowercase hex on one line. For the example above:

```text
12348400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
```

If no reply arrives **within 1 second** of sending, print an error and exit with
status 1. Do not retry. Stage 3 will make `ask` pickier about which datagram it
accepts; for now, the first one that arrives is the reply.

## How to approach it

1. Write a function that encodes a name and validates it, and another that
   builds the query from ID, name and type. `query` and `ask` share them.
2. Keep the routes in a map from IP to address.
3. Open a [UDP socket](ref:udp-socket "Create a UDP socket, send a datagram and receive another")
   (one per session is enough), send with `sendto`, and read with
   [a timeout](ref:read-timeout "Stop waiting for a datagram after a deadline").
4. Reserve a receive buffer of 65535 bytes: a datagram larger than your buffer
   gets cut.

Once you are done you can talk to a real root server, with no harness and no
route: `ask 198.41.0.4 1 com NS` sends the query to port 53 of
a.root-servers.net.

## How to test locally

Copy the input of a test into `scenario.txt` and run it the way Shipcode does:

```sh
./.shipcode/harness ./.shipcode/app < scenario.txt               # Go and Rust
python3 harness/run.py python3 main.py < scenario.txt             # Python
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < scenario.txt
```

With `DNS_HARNESS_TRACE=1` you see on stderr every datagram the fake servers
receive.

## Debugging

- `harness: ... ignoró una consulta inesperada: <hex>` (an unexpected query was
  ignored): the bytes you sent do not
  match `@query`. Compare them with your `query` output: usually the flags (you
  set RD), a count, or the name's case.
- `ask` times out on every test: you sent to the IP in the command instead of the
  route's port, or you did not read the route before `ask`.
- You print only part of the reply: your receive buffer is too small.
- `example.com.` and `example.com` give different bytes: strip a single final dot
  before splitting.
- The root name produces `0000…`: `.` is just `00`, without an empty label
  before it.

## Acceptance criteria

- Complete query for `www.example.com A`.
- A final dot does not change the bytes.
- The root name encodes as a single zero byte.
- QTYPE codes for A, NS, CNAME, MX, TXT and AAAA.
- Label bytes keep their original case.
- Labels with underscores, hyphens and digits.
- A 63-byte label is valid; a 64-byte one is rejected.
- An empty label between two dots is rejected.
- A name whose encoding exceeds 255 bytes is rejected.
- A type outside the supported list is rejected.
- A name with a character outside letters, digits, `-` and `_` is rejected.
- `ask` sends the query over UDP and prints the reply bytes.
- `ask` reaches the address given by the route of that server.
- Two exchanges in the same session.
- `ask` fails with an error when no reply arrives within 1 second.
- `ask` rejects an invalid IPv4 address.
