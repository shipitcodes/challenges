## Trust, but verify

You already flush the memtable to SSTables and read keys back from them. So far you have trusted every byte of those files. Disks, filesystems and bugs can damage a table long after it was written, and a reader that trusts damaged bytes either crashes on a nonsense length or, worse, returns a wrong value as if it were correct. In this stage you **validate every table at startup** and **verify every block you read**.

## Validation at startup

When a session opens a table (every `NNNNNN.sst` in the directory), check its footer before reading any command:

- the file has at least 20 bytes;
- its last 4 bytes are `LSM1`;
- index offset ≤ filter offset ≤ file size − 20.

If any check fails, the table cannot be located at all: print `error: corrupt table <file name>` to stderr (for example `error: corrupt table 000001.sst`), print nothing to stdout and exit with code 1. A test truncates a table by one byte and expects:

```sh
kv data <<'EOF' || echo "exit=$?"
get a
EOF
```

```text
exit=1
```

with `error: corrupt table 000001.sst` on stderr. Startup reads only footers (and, in later stages, the index and filter); it does **not** read the data blocks.

## Verification of each block you read

When `get` reads a data block, verify it before trusting any entry:

1. The block lies inside the data region: `offset + 8 ≤ index offset`, and its payload length `P` satisfies `offset + 8 + P ≤ index offset`.
2. The CRC-32 of the `P` payload bytes equals the 4 bytes that follow the payload.
3. Every entry fits inside the payload (its header and its `K + V` bytes).

If any check fails, answer `error corruption` for that command and continue with the next one. The rest of the table, and the rest of the session, keep working:

```sh
kv data <<'EOF'
put a aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
put b bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
put c cccccccccccccccccccccccccccccc
put d dddddddddddddddddddddddddddddd
EOF
printf 'X' | dd of=data/000001.sst bs=1 seek=107 conv=notrunc 2>/dev/null
kv data <<'EOF'
get c
get a
get d
put e 5
get e
EOF
```

Each entry here takes 40 bytes, so the table has two blocks of 88 bytes: `[a, b]` at offset 0 and `[c, d]` at offset 88. Byte 107 is inside the value of `c`. Expected output:

```text
ok
ok
ok
ok
error corruption
value aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
error corruption
ok
value 5
```

Verification is **lazy**: you only check blocks you actually read. A damaged block you never touch does not stop the database from opening, and `tables` still lists the table. That is how real engines behave (LevelDB and RocksDB verify block checksums on read): checking every block at startup would make opening a large database as slow as reading all of it.

## Errors on the two channels

- Damage you discover **while answering a command** is an in-band response, `error corruption`; the session continues.
- Damage that makes the database impossible to open is **fatal**: `error: …` on stderr, exit code 1.

## Implementation direction

- Check every length against the space that remains **before** slicing. A damaged length such as `ff ff ff 7f` must produce `error corruption`, not a panic.
- Centralize "read and verify the block at this offset" in one function that returns the decoded entries or a corruption error; scans and compaction will reuse it.
- Read the footer from the end of the file: its position is `size − 20`.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
put d 4
EOF
n=$(( $(wc -c < data/000001.sst) - 1 ))
dd if=data/000001.sst of=cut bs=1 count=$n 2>/dev/null
mv cut data/000001.sst
kv data <<'EOF' || echo "exit=$?"
get a
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- The program panics with an index out of range: a length was used before being checked.
- `get a` fails although only the second block is damaged: you verify all blocks when opening, or you read blocks you do not need.
- The fatal tests fail with exit 0: you validate the footer lazily; it must happen before the first command.
- A damaged checksum goes unnoticed: you compute the CRC over the wrong bytes (it covers the payload only, not the length prefix).

## Acceptance criteria

- A get that reads a corrupted block answers `error corruption` and the session continues.
- A damaged block checksum is detected.
- A block length beyond the data region is corruption, not a crash.
- Opening the database does not require every block to be valid.
- A table missing its last byte stops startup with exit 1.
- A footer without the `LSM1` magic stops startup.
- A table shorter than its footer stops startup.
- Tables alone are enough to answer after the WAL is removed.
- An empty value is read back from a table.
- Keys before, between and after the table keys are not found.
