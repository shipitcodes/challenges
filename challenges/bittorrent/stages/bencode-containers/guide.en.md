## From scalars to structures

You already decode integers and byte strings and print them unambiguously. A
`.torrent` file is a **dictionary** that contains strings, integers, lists and
other dictionaries. In this stage `bt decode` handles the two container types,
nested to any depth, with the same strictness as before.

## Containers in bencode

- **List:** `l`, zero or more values, `e`. `l4:spami42ee` is `["spam", 42]`.
- **Dictionary:** `d`, zero or more key/value pairs, `e`. Every key is a byte
  string. `d3:cow3:moo4:spaml1:a1:bee` is `{"cow": "moo", "spam": ["a", "b"]}`.

[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "The original BitTorrent specification, including bencode")
requires dictionary keys to appear **sorted as raw byte strings**. Your decoder
enforces it: each key must be strictly greater than the previous one, which
also forbids repeated keys. Compare keys byte by byte as unsigned values
(0x00 to 0xFF); when one key is a prefix of the other, the shorter one comes
first. So `Z` (0x5A) comes before `a` (0x61), `a` comes before `ab`, and a key
`\xff` comes after `a`.

```mermaid
---
title: A value is decoded from its first byte
---
flowchart LR
  start[first byte] -->|i| int[integer up to e]
  start -->|0-9| str[length, colon, bytes]
  start -->|l| list[values until e]
  start -->|d| dict[sorted key and value pairs until e]
  list -->|each item| start
  dict -->|each value| start
```

## Contract

Everything from the previous stage still applies. Additionally:

- Lists and dictionaries may nest to any depth you will meet in a `.torrent`.
- Reject a dictionary key that is not a byte string (`di1ei2ee`, `dlei1ee`),
  keys out of order (`d1:bi1e1:ai2ee`, `d2:abi1e1:ai2ee`, `d1:\377i1e1:ai2ee`),
  a repeated key (`d1:ai1e1:ai2ee`), a key without a value (`d1:ae`), and
  containers that end before their `e` (`l4:spam`, `li1e`, `d1:ai1e`).
- The input is still exactly one value: `lee` and `dei0e` are rejected.

In these examples `\377` is the single byte 0xFF, written in the octal notation
of `printf`.

Output format:

- A list prints as `[` + its items separated by `, ` (comma and space) + `]`;
  an empty list prints `[]`.
- A dictionary prints as `{` + its pairs separated by `, ` + `}`, each pair as
  `key: value` with the key printed like any string; an empty dictionary prints
  `{}`. Pairs keep the file order, which is the sorted order.
- Scalars print as in the previous stage. Everything stays on one line.

## Example

```sh
printf 'l4:spami42ee' | bt decode
printf 'd3:cow3:moo4:spaml1:a1:bee' | bt decode
printf 'd1:Zi1e1:ai2ee' | bt decode
printf 'd1:bi1e1:ai2ee' | bt decode || echo "exit=$?"
```

stdout:

```text
["spam", 42]
{"cow": "moo", "spam": ["a", "b"]}
{"Z": 1, "a": 2}
exit=1
```

The tests also decode a whole `.torrent` file, like the one you will read in the
next stage: a dictionary whose `info` dictionary contains a 20-byte binary
`pieces` string, printed with `\x` escapes.

## Implementation direction

- Extend your "decode the value at this position" function: after `l` or `d`,
  loop until you see `e`, decoding each element with the same function.
- For dictionaries, check that the next byte starts a string before decoding a
  key, and compare each key with the previous one using an unsigned
  lexicographic comparison ([byte comparison](ref:compare-bytes "Compare two byte sequences as unsigned values")).
- Represent a dictionary in a way that keeps its order and supports byte-string
  keys (a list of pairs works everywhere). Python's `bytes` compare correctly
  out of the box; Java's `byte[]` do not.
- A missing `e` shows up as reaching the end of the input inside the loop.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
printf 'l4:spami42ee' | bt decode
printf 'd3:cow3:moo4:spaml1:a1:bee' | bt decode
printf 'd1:Zi1e1:ai2ee' | bt decode
printf 'd1:bi1e1:ai2ee' | bt decode || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `d1:Zi1e1:ai2ee` rejected: you compare case-insensitively or as text.
- `d1:\377i1e1:ai2ee` accepted: you compare signed bytes (0xFF as −1).
- `d1:ai1e2:abi2ee` rejected: when one key is a prefix of the other, the shorter
  one goes first.
- Dictionary printed in a different order: a hash map lost the file order.
- Output with spaces in different places: the separator is exactly `, `
  between items and `: ` between key and value.

## Acceptance criteria

- `l4:spami42ee` prints `["spam", 42]`.
- Empty lists and dictionaries, also nested, print `[]` and `{}`.
- A dictionary with a list inside prints with keys and values.
- Nested lists and dictionaries print recursively.
- Keys sorted as unsigned bytes are accepted, including prefix keys.
- Keys out of order are rejected, while a sorted dictionary is accepted.
- A repeated key is rejected.
- A key that is not a string is rejected.
- Containers without their `e` and keys without a value are rejected.
- Bytes after a complete container are rejected.
- A complete `.torrent` file decodes, with its binary `pieces` escaped.
