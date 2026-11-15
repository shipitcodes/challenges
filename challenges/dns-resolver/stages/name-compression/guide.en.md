## Why names get compressed

`decode` already reads complete messages with written-out names. Real servers
almost never send them that way: the same names (`www.example.com`,
`example.com`, `ns1.example.com`) repeat in the question, the owners of the
records, and inside RDATA. To save bytes, DNS replaces a repeated name, or its
ending, with a **pointer** to an earlier spot in the message
([RFC 1035 §4.1.4](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.4 "Message compression: a 2-byte pointer replaces a name or its suffix")).

In this stage `decode` learns to follow pointers safely. The output format does
not change: a compressed message prints exactly like its uncompressed version.

## How a pointer works

Look at the two high bits of each length byte:

```text
00xxxxxx   a normal label of length 0-63 (0 is the end of the name)
11xxxxxx   a pointer: these 6 bits and the next byte form a 14-bit offset
01xxxxxx   reserved: error
10xxxxxx   reserved: error
```

The offset counts from the first byte of the message (the first byte of the ID
is offset 0). The name continues at that offset, and **the pointer ends the
name**: no zero byte follows it.

A typical answer: the question name starts at offset 12, right after the header,
so the answer owner is just `c00c`:

```text
decode 12348500000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr aa rd; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 0
;; QUESTION SECTION:
;www.example.com. IN A
;; ANSWER SECTION:
www.example.com. 300 IN A 203.0.113.80
```

A name may start with labels and end in a pointer, and a pointer may lead to a
name that ends in another pointer. In one of the tests:

```mermaid
---
title: A chain of pointers
---
flowchart LR
  a["offset 75: c0 36"] --> b["offset 54: 04 smtp, c0 21"]
  b --> c["offset 33: 04 mail, c0 10"]
  c --> d["offset 16: 07 example 03 com 00"]
```

The name read at 75 is `smtp.mail.example.com.`. Names inside RDATA (the target
of an NS) are compressed the same way; RDLENGTH counts the bytes that are
physically in the record, so a 2-byte pointer counts as 2.

## Where the next field begins

`read_name` returns two things: the name and the offset where the next field
starts. With compression, that offset is **2 bytes after the first pointer** you
find, not after the bytes you read when following the jumps. If you take it from
the end of the last label you followed, everything after the first compressed
name comes out wrong.

## Rules that keep you out of trouble

A malicious packet can try to trap you in a loop (a pointer to itself) or make
you build an endless name. Apply these rules and every name finishes in a few
steps:

- A pointer must point **strictly before** the position where the pointer itself
  starts. A pointer to its own position or forward is an error. Since every jump
  goes backwards, no cycle is possible.
- The length bytes `01xxxxxx` and `10xxxxxx` are an error.
- If the packet ends after the first byte of a pointer, that is an error.
- The expanded name, counting each label with its length byte plus the final
  zero byte, is at most 255 bytes; past that, it is an error. A chain of four
  63-byte labels (257 bytes) is rejected even though each pointer is valid.

As in stage 4, on error you print nothing for that message.

## How to approach it

Extend your `read_name`:

1. Keep a reading position, separate from the "end of the name" position, which
   you set only the first time you find a pointer.
2. When you find `11xxxxxx`, check that the second byte exists, compute the
   target, check that it is lower than the current position, and jump there.
3. Add up the expanded length as you append labels and stop past 255.
4. When you reach the zero byte, return the name and the end: either the one you
   set at the first pointer, or the position after that zero.

## Debugging

- `www.example.com.` comes out as `.` or with garbage: you treated `c0` as the
  length of a 192-byte label.
- The record after a compressed name is decoded wrong: you return the end of the
  last label you followed instead of "first pointer + 2".
- The self-pointer test hangs until the timeout: you are missing the
  backwards-only check.
- The long-name test passes as success: you count characters of the joined text
  instead of wire bytes, or you do not count the names reached through pointers.
- Case changes after a pointer: copy the bytes of the target as they are.

## Acceptance criteria

- The answer owner is a pointer to the question name.
- NS targets and glue owners reuse earlier names.
- Root priming answer with names compressed inside RDATA.
- A pointer may lead to a name that ends in another pointer.
- Labels reached through a pointer keep their case.
- A pointer to itself is rejected.
- A forward pointer, which could form a cycle, is rejected.
- A packet that ends in the middle of a pointer is rejected.
- A length byte with the reserved `01` or `10` prefix is rejected.
- A name longer than 255 bytes built with pointers is rejected.
