## The project in one minute

By the end of the eight stages your program will be a real **iterative DNS
resolver**: it builds queries byte by byte, sends them over UDP, decodes the
answers, walks from the root servers down to the authoritative server, follows
aliases, and keeps a cache that honours each record's TTL. Along the way it also
works as a small packet lab, so you can see every byte you produce and receive.

The same program serves every stage. It reads a **session** on stdin, one
command per line, and writes results to stdout:

```text
header id=4660 rd qdcount=1
```

```text
123401000001000000000000
```

In this stage you implement `header`. Later stages add `query`, `route`, `ask`,
`decode`, `root`, `resolve`, and `now`; every command you finish keeps working
until the end, because Shipcode re-runs the tests of the stages you have already
passed.

## How a session works

These rules hold for every stage:

- Each line is one command. Its words are separated by spaces or tabs.
- Empty lines, lines with only spaces, and lines whose first word starts with
  `#` are ignored. They print nothing.
- Results go to stdout, one result per line, each ending in a newline. Nothing
  else may reach stdout.
- If a line is invalid (unknown command, missing argument, value out of range),
  print `error: <reason>` to stderr and exit with status **1** right away. The
  lines you already printed stay on stdout; the following lines are not run.
- When input ends, exit with status 0.
- Numbers in commands are written with decimal digits only: `4660`, never
  `0x1234`, `-1`, or `+3`.

The reason after `error:` is up to you; the tests check only that stderr contains
`error:`, the exit status, and the exact stdout.

## Your starter and how to run it

Open your starter's README. Your code lives in `main.go`, `src/main.rs`, or
`main.py`. The `harness/` folder holds the test harness: **do not modify it**.
Every test sends its input to the harness, and the harness passes it to your
program. From stage 2 on it also starts fake DNS servers; for now it just
forwards the lines.

Build (Go and Rust) and try one line:

```sh
# Go
go build -o .shipcode/app . && go build -o .shipcode/harness ./harness
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
# Rust
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs && rustc --edition 2021 -o .shipcode/harness harness/main.rs
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
# Python
printf 'header id=4660 rd qdcount=1\n' | python3 harness/run.py python3 main.py
```

The unfinished starter answers `error: implementa el comando header (etapa 1)`
and exits with status 1, so every test fails on purpose. Then run
`shipcode test`, and `shipcode submit` once everything passes.

Use only your language's standard library. DNS libraries and the operating
system's resolver are off limits: the point is to build them.

## The 12-byte header

Every DNS message, question or answer, starts with a fixed
[header](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.1 "RFC 1035 §4.1.1: layout of the 12-byte DNS header")
of six 16-bit fields. Each field is stored in
[network byte order](https://www.rfc-editor.org/rfc/rfc1035#section-2.3.2 "RFC 1035 §2.3.2: the most significant byte goes first on the wire (big-endian)"):
the most significant byte first.

```text
offset  field     meaning
0-1     ID        identifier the answer copies, to pair it with its query
2-3     flags     QR, OPCODE, AA, TC, RD, RA, Z and RCODE packed in 16 bits
4-5     QDCOUNT   number of questions
6-7     ANCOUNT   number of answer records
8-9     NSCOUNT   number of authority records
10-11   ARCOUNT   number of additional records
```

The flags word, from bit 15 (most significant) to bit 0:

```text
bit   15   14 13 12 11   10   9    8    7    6 5 4   3 2 1 0
      QR   OPCODE        AA   TC   RD   RA   Z       RCODE
```

- **QR** 1 in an answer, 0 in a query.
- **OPCODE** 4 bits: the kind of operation (0 is a standard query).
- **AA** the answer comes from an authoritative server.
- **TC** the message was truncated.
- **RD** recursion desired; **RA** recursion available.
- **Z** 3 reserved bits. Your encoder always leaves them at 0.
- **RCODE** 4 bits: the result (0 no error, 3 name does not exist…).

For example, `id=4660 rd qdcount=1` is ID `0x1234`, flags with only bit 8 set
(`0x0100`), one question, and zeros in the other counters:

```text
12 34 | 01 00 | 00 01 | 00 00 | 00 00 | 00 00
```

## The `header` command

```text
header [field=value | flag]...
```

- Fields with a value: `id`, `qdcount`, `ancount`, `nscount`, `arcount` (0 to 65535) and `opcode`, `rcode` (0 to 15).
- Flags without a value: `qr`, `aa`, `tc`, `rd`, `ra`.
- They may come in any order, each at most once. A missing field is 0.
- The output is the 12 bytes as **24 lowercase hexadecimal digits**.

More examples, taken from the tests:

```text
header id=65535 qr rd ra qdcount=1 ancount=2
header opcode=2
header id=7 qr aa rd ra rcode=3 qdcount=1
header qdcount=1 ancount=258 nscount=4096 arcount=65535
```

```text
ffff81800001000200000000
000010000000000000000000
000785830001000000000000
00000000000101021000ffff
```

Errors: an unknown word (`header id=1 xx`), a value too large (`id=65536`,
`opcode=16`), or one that is not decimal digits (`id=0x10`, `id=-1`). An unknown
command such as `frobnicate` is also an error.

## How to approach it

1. Read all of stdin, split it into lines, and skip the blank ones and the
   comments.
2. Split each line into words and dispatch on the first one.
3. For `header`, walk the words: `key=value` pairs set a field, bare words set a
   flag. Validate everything before printing.
4. Build the flags word with shifts and ORs: `opcode << 11`, a flag at bit `n`
   is `1 << n`, and `rcode` goes in the low 4 bits.
5. Write the six fields as 16-bit big-endian numbers
   ([pack them](ref:be-bytes "Write a 16-bit number as two bytes, most significant first"))
   and print them as [hexadecimal](ref:hex-encode "Two lowercase hex digits per byte").

A 16-bit value `v` becomes the bytes `v >> 8` and `v & 0xff`, in that order.

## Debugging

- `0100…` instead of `0001…` for `qdcount=1`: you wrote little-endian bytes.
- `rd` shows up as `0001` in the flags: you numbered bits from the left; RD is
  bit 8 counting from 0 at the least significant end.
- `opcode=15` spills into the AA bit: mask to 4 bits before shifting, and shift
  by 11, not 12.
- An error test fails with the right message but `stdout` is empty: print the
  results of earlier lines before exiting (flush your output).
- A comment test fails: the line `  ` (spaces only) must be ignored too.

## Acceptance criteria

- A standard query header (`id`, `rd`, `qdcount`) encodes correctly.
- A header with no words is 24 zeros.
- A response with ID 65535, QR, RD, RA and two answers.
- Each flag sets exactly its own bit.
- OPCODE occupies bits 14 to 11.
- RCODE occupies the four low bits.
- All flags with OPCODE 15 and RCODE 15 do not overlap.
- The four counters are written in order, big-endian.
- The words may come in any order.
- Blank lines and `#` comments produce no output.
- An ID over 65535 and an OPCODE over 15 are rejected.
- An unknown flag or field, a value that is not decimal digits, and an unknown
  command are rejected.
- An error stops the session but keeps the output of earlier lines.
