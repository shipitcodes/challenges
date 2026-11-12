## After the header

`decode` already prints the header. Now it prints the rest of the message: the
questions and the three sections of
[resource records](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.3 "RFC 1035 §4.1.3: the common layout of every resource record")
(answer, authority, additional). The counters in the header say how many of each
follow, one after another, with no separators.

```mermaid
---
title: Order of a DNS message
---
flowchart LR
  h[Header, 12 bytes] --> q[QDCOUNT questions]
  q --> an[ANCOUNT answer records]
  an --> ns[NSCOUNT authority records]
  ns --> ar[ARCOUNT additional records]
```

## The pieces

A question is a name, QTYPE (2 bytes) and QCLASS (2 bytes), the same layout you
encoded in stage 2. A resource record (RR) is:

```text
NAME      labels, as in the question
TYPE      2 bytes
CLASS     2 bytes
TTL       4 bytes, seconds the record may be kept, unsigned
RDLENGTH  2 bytes, length of RDATA
RDATA     RDLENGTH bytes, whose meaning depends on TYPE
```

All numbers are big-endian. In this stage you interpret two types:

- **A** (1): RDATA is exactly 4 bytes, an
  [IPv4 address](https://www.rfc-editor.org/rfc/rfc1035#section-3.4.1 "RFC 1035 §3.4.1: A RDATA is a 32-bit Internet address"),
  printed as four decimals separated by dots.
- **NS** (2): RDATA is a
  [name](https://www.rfc-editor.org/rfc/rfc1035#section-3.3.11 "RFC 1035 §3.3.11: NS RDATA is the name of an authoritative server"),
  the name server of the zone. The name must take exactly RDLENGTH bytes.

Every other type prints in the generic form from
[RFC 3597](https://www.rfc-editor.org/rfc/rfc3597#section-5 "Text form for unknown types and classes: TYPEn, CLASSn and # length hex"):
`\# <length> <rdata in lowercase hex>`, or just `\# 0` when RDLENGTH is 0. Stage 7
gives AAAA, CNAME, MX and TXT their own format; until then they would also be
generic, and the tests of this stage and the next one do not include them.

## Full output of `decode`

After the two header lines, for each section whose counter is not zero:

```text
;; QUESTION SECTION:
;<name> <class> <type>
;; ANSWER SECTION:
<name> <ttl> <class> <type> <rdata>
;; AUTHORITY SECTION:
...
;; ADDITIONAL SECTION:
...
```

- One line per question (with a leading `;`) or per record, in packet order.
- Fields separated by exactly one space.
- `<class>` is `IN` for 1 and `CLASS<n>` otherwise. `<type>` is `A` or `NS` (and
  the other names from stage 2), or `TYPE<n>`.
- `<ttl>` is the 32-bit field as an unsigned decimal, exactly as it arrives:
  `4294967295` is valid.
- A section whose counter is zero prints nothing, not even its title. A
  header-only message still prints its two lines.

Names print as text: labels joined by dots, **always with a final dot**; the
root name is `.`. Keep the case of the bytes. Inside a label, the bytes
`. \ " ( ) ; @ $` are printed with a `\` in front, and any byte outside 0x21–0x7E
(space, control characters, non-ASCII) as `\` plus three decimal digits:
a label holding `a.b` prints as `a\.b`, and `my host` as `my\032host`
([master file format](https://www.rfc-editor.org/rfc/rfc1035#section-5.1 "RFC 1035 §5.1: the text form of names and the \\X and \\DDD escapes")).

An example from the tests:

```text
decode 12348500000100010000000003777777076578616d706c6503636f6d000001000103777777076578616d706c6503636f6d00000100010000012c0004cb007150
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr aa rd; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 0
;; QUESTION SECTION:
;www.example.com. IN A
;; ANSWER SECTION:
www.example.com. 300 IN A 203.0.113.80
```

The record, byte by byte: the name, `0001` (A), `0001` (IN), `0000012c`
(TTL 300), `0004` (RDLENGTH) and `cb007150` (203.0.113.80). A referral looks like
this:

```text
;; AUTHORITY SECTION:
example.com. 172800 IN NS ns1.example.com.
example.com. 172800 IN NS ns2.example.com.
;; ADDITIONAL SECTION:
ns1.example.com. 172800 IN A 198.51.100.10
ns2.example.com. 172800 IN A 198.51.100.11
```

## Strict bounds

A decoder that trusts the counters reads beyond the end of the packet. Before
each read, check that the bytes exist. `decode` fails with an error when:

- the packet ends inside a name, a question, the fixed fields of a record, or
  its RDATA (for example, when ANCOUNT promises two records and only one
  arrives);
- an A record has an RDLENGTH other than 4;
- the name of an NS record does not fill its RDLENGTH exactly;
- bytes remain after the last record.

On error nothing is printed for that message, not even the header lines: decode
the whole message first and print after.

## How to approach it

1. Use an offset that only moves forward and helpers that read
   [big-endian numbers](ref:read-be "Read 2 or 4 bytes as a big-endian unsigned integer")
   after checking the length.
2. Write `read_name(packet, offset)` that returns the printed name and the offset
   right after the name. The NAME of a record and the RDATA of an NS use it.
   Names in this stage are not compressed: a length byte whose two high bits are
   not `00` is still an error for you. Stage 5 handles it.
3. For RDATA, slice exactly RDLENGTH bytes and interpret them by type.
4. Store the decoded message in a structure (header, questions, three lists of
   records) instead of printing as you go: the resolver of stage 6 uses that
   structure directly.

## Debugging

- `www.example.com 300 …` without the final dot: every name ends in `.`.
- `;. IN NS` comes out as `; IN NS` or `;.. IN NS`: the root name is just `.`.
- TTL comes out negative: you read it as a signed 32-bit integer.
- The trailing-bytes test passes as success: compare the final offset with the
  packet length.
- The truncated-packet test crashes your program: check before each read; a
  failed index is not an `error:` line.

## Acceptance criteria

- Response with a question and one A record.
- Several A records keep their order.
- Referral with NS records in authority and glue in additional.
- The root name prints as a single dot.
- NXDOMAIN response that carries only the question.
- Unknown types and classes use the generic `TYPEn`, `CLASSn` and `\#` form.
- TTL is an unsigned 32-bit number.
- A dot or a space inside a label is escaped.
- Names keep the case they have in the packet.
- A packet that ends inside the question is rejected.
- A packet with fewer records than ANCOUNT says is rejected.
- An RDLENGTH that goes past the end of the packet is rejected.
- An A record whose RDATA is not 4 bytes is rejected.
- An NS record whose name does not fill RDLENGTH is rejected.
- Bytes left over after the last record are rejected.
