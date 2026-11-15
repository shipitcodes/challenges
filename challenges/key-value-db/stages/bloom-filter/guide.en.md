## Skipping tables you do not need

You already read at most one block per table thanks to the sparse index. A `get` of a key that does not exist still reads one block from **every** table whose key range covers it, and an LSM engine can have many tables. A [Bloom filter](https://dl.acm.org/doi/10.1145/362686.362692 "Burton Bloom's 1970 space-efficient set membership test with false positives but no false negatives") answers, using a few bytes kept in memory, one question: "is this key **definitely not** in the table?" If the answer is yes, the table is skipped without touching disk. In this stage you write the filter section, the last missing part of the table format, and consult it before the index.

## How the filter works

The filter is an array of `m` bits, all zero at first. To **add** a key, compute `k = 7` bit positions from its hash and set those bits. To **test** a key, compute the same 7 positions:

- if any of them is 0, the key was never added: a **negative**, guaranteed;
- if all of them are 1, the key is _probably_ there: read the block to find out. When it is not, that was a **false positive**.

There are no false negatives: a key that was added always finds its 7 bits set. With `n` keys, `m` bits and `k` hash positions, the false positive rate is approximately

$$
p \approx \left(1 - e^{-kn/m}\right)^{k}
$$

which, with the 10 bits per key and 7 positions used here, is about 0.8%.

## The exact filter

Everything is fixed so every implementation produces the same bytes:

- `n` is the table's entry count, **tombstones included**.
- The filter has `ceil(10 × n / 8)` bytes, so `m = 8 × bytes` bits. With 4 entries: 5 bytes, 40 bits.
- The hash is [FNV-1a](https://www.rfc-editor.org/rfc/rfc9923 "Fowler/Noll/Vo hash: XOR each byte into the state, then multiply by the FNV prime") 64-bit over the key bytes: start with `h = 0xcbf29ce484222325`; for each byte, `h = h XOR byte`, then `h = h × 0x100000001b3` modulo 2⁶⁴. Check value: FNV-1a 64 of `a` is `0xaf63dc4c8601ec8c`.
- Split it: `h1 = h mod 2³²` (low 32 bits) and `h2 = h >> 32` (high 32 bits).
- The 7 positions are `p_i = (h1 + i × h2) mod m` for `i = 0 … 6`, computed with 64-bit unsigned integers (no overflow is possible: both halves are below 2³²).
- Bit `p` is bit `p mod 8` (value `1 << (p mod 8)`) of byte `p / 8`.

The multiplication must [wrap around](ref:wrapping-mul "Multiplies modulo 2⁶⁴ instead of failing on overflow"): Go's unsigned `*` already does (and its standard library offers `fnv.New64a`); in Rust use `wrapping_mul`, because a plain `*` panics on overflow in debug builds.

The filter section is the filter bytes followed by their CRC-32. The footer's filter offset points at the first filter byte, and the section ends where the footer begins. At startup, read the filter of every table and check its CRC-32; a mismatch is fatal (`error: corrupt table <file name>`, exit 1).

### A complete table

For `put ant 1`, `put bee 22`, `delete cat`, `put dog 4444` the table has 111 bytes:

```text
0   37 00 00 00                     data block: payload of 55 bytes
4   01 03 00 00 00 01 00 00 00 61 6e 74 31               ant = 1
17  01 03 00 00 00 02 00 00 00 62 65 65 32 32            bee = 22
31  02 03 00 00 00 00 00 00 00 63 61 74                  cat, tombstone
43  01 03 00 00 00 04 00 00 00 64 6f 67 34 34 34 34      dog = 4444
59  45 90 77 e4                     crc32 of the payload
63  03 00 00 00 61 6e 74 00 00 00 00 3f 00 00 00         index: "ant", offset 0, size 63
78  8b 6e dd 9d                     crc32 of the index entry
82  a9 12 6d 8e 16                  filter: 40 bits
87  09 cd de 50                     crc32 of the filter
91  3f 00 00 00 52 00 00 00 04 00 00 00 00 00 00 00 4c 53 4d 31
                                    footer: index 63, filter 82, 4 entries, level 0, LSM1
```

The positions for each key, with `m = 40`:

```text
ant  fnv 0xe6f7a71905200db6  bits 22 31 0 9 18 27 36
bee  fnv 0x002b0f19132cc9df  bits 7 0 33 26 19 12 5
cat  fnv 0xf5e307190ce4a327  bits 7 16 25 34 3 12 21
dog  fnv 0xcaaf3b18f47478e9  bits 33 33 33 33 33 33 33
```

`dog` shows a known weakness of plain double hashing: its `h2` is a multiple of 40, so all seven probes land on the same bit. Production filters perturb the step to avoid it; here the formula stays simple so the bytes are reproducible.

## The read path with the filter

For each table in search order:

1. Test the key against the filter. If it is a negative, increment the session counter `bloom_negatives` and go to the next source.
2. Otherwise continue exactly as before: index, at most one block, `blocks_read`.

```mermaid
---
title: get through one table
---
flowchart LR
  bloom{filter says maybe?} -- no --> next[next table, bloom_negatives + 1]
  bloom -- yes --> index{index has a block?}
  index -- no --> next2[next table]
  index -- yes --> block[read one block, blocks_read + 1]
```

`stat bloom_negatives` prints the counter; like `blocks_read`, it starts at 0 in every session and only `get` changes it.

**Tombstones go into the filter.** If a newer table holds a tombstone for `x` but its filter did not include `x`, a lookup would skip that table and find the older value: a deleted key would come back to life.

## Implementation direction

- Build the filter from the same sorted entries you use for the blocks, during flush (and later compaction).
- Keep the filter bytes of each table in memory next to its index.
- Write a tiny check for FNV-1a with the value of `a` above before debugging whole tables.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put ant 1
put bee 22
delete cat
put dog 4444
EOF
od -A d -t x1 data/000001.sst
kv data <<'EOF'
get bat
get ant
stat blocks_read
stat bloom_negatives
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `000001.sst different` only in the filter bytes: check the byte size (`ceil(10n/8)`), the bit order inside a byte (bit 0 is the least significant) and that `h1` is the low half.
- Wrong FNV values: you used FNV-1 (multiply, then XOR) instead of FNV-1a (XOR, then multiply), or a different offset basis.
- A deleted key reappears: tombstone keys are missing from the filter.
- `bloom_negatives` is too high: a table rejected by the filter counts once, not once per bit.

## Acceptance criteria

- The complete table matches: data, index, Bloom filter and footer.
- A missing key rejected by the filter reads no block.
- A false positive costs one block read and still answers `not_found`.
- A present key always passes the filter.
- Tombstone keys are added to the filter so deletes are found.
- Every table that rejects the key counts one Bloom negative.
- A damaged filter block stops startup.
- `bloom_negatives` starts at 0 in every session.
