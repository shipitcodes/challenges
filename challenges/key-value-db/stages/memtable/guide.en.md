## Getting ready for disk

You already have a durable engine: a checksummed WAL replayed after crashes into an in-memory map. An LSM engine does not keep that map forever; it periodically writes it to disk as a **sorted** file. This stage turns your map into a **memtable**: an ordered structure that also remembers deletes. You will make it visible with a new inspection command, `memtable`.

## Two ideas

**Order.** Keys are kept sorted by their bytes, compared as unsigned values, lexicographically: compare byte by byte, and when one key is a prefix of the other, the shorter one goes first. This is not alphabetical or locale order:

```text
Zebra    0x5a first: uppercase letters are smaller than lowercase
apple    0x61
éclair   0xc3 0xa9: UTF-8 bytes of accented letters are large
```

**Tombstones.** A `delete` no longer removes the entry: it replaces it with a **tombstone**, a marker that says "this key is deleted". As soon as data lives on disk, a delete that simply forgot the key would let an older value on disk resurface. A tombstone is recorded even when the key never existed (deletes are blind writes), and a later `put` turns it back into a value.

The memtable holds one **entry** per distinct key, value or tombstone. Overwriting a key replaces its entry; it does not add a new one.

## The `memtable` command

`memtable` (no arguments) prints every entry in key order, one per line, then `end <count>`:

```text
value <key> <value>
tombstone <key>
end <count>
```

```sh
kv data <<'EOF'
put a 1
put b 2
delete a
memtable
get a
EOF
```

```text
ok
ok
ok
tombstone a
value b 2
end 2
not_found
```

`memtable now` (any argument) answers `error bad arguments`. An empty memtable prints just `end 0`.

Replaying the WAL must rebuild exactly the same memtable, tombstones included: a replayed delete record becomes a tombstone.

```sh
kv data <<'EOF'
put b 2
put a 1
delete c
EOF
kv data <<'EOF'
memtable
EOF
```

```text
ok
ok
ok
value a 1
value b 2
tombstone c
end 3
```

Every test in this stage stores at most three distinct keys. The next stage writes the memtable to disk as soon as it holds four entries, and the tests are designed so that they keep passing then.

## Implementation direction

- An [ordered structure](ref:ordered-map "Keeps entries sorted by key as you insert them") from key bytes to "value or tombstone" fits naturally. In Rust, `BTreeMap<Vec<u8>, Option<Vec<u8>>>` (`None` as the tombstone) already orders keys bytewise. In Go, keep a sorted slice (binary search to find the insertion point) or a skip list, or keep a map and sort the keys when you need order. [Bytewise comparison](ref:compare-bytes "Lexicographic comparison of byte sequences as unsigned values") is built in: `bytes.Compare` or plain `string` comparison in Go, `Ord` on `[u8]` in Rust.
- Production memtables are usually skip lists, because they allow concurrent readers while one writer inserts; any ordered structure meets the contract here.
- `get` on a tombstone answers `not_found`, exactly as before.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put éclair 3
put apple 2
put Zebra 1
delete apple
memtable
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `apple` before `Zebra`: you are using a case-insensitive or locale-aware comparison.
- `a` after `ab`: your comparison does not put a prefix first.
- A deleted key is missing from the listing: you removed the entry instead of storing a tombstone.
- After a restart the tombstone is gone: replay of a delete record must also create a tombstone.

## Acceptance criteria

- `memtable` lists entries in key order.
- An empty memtable prints `end 0`.
- Repeated puts keep one entry with the latest value.
- `delete` replaces the value with a tombstone.
- Deleting an absent key still records a tombstone.
- A put after delete turns the tombstone back into a value.
- Keys sort by unsigned bytes, not by locale.
- A key sorts before longer keys that start with it.
- Replaying the WAL rebuilds values and tombstones.
- `memtable` takes no arguments.
