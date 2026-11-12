## Removing the holes

You already have a complete collector: it marks, sweeps, reuses holes, triggers itself and separates generations. One problem remains, and you already saw it in the free-list stage: free memory can be split into holes too small to use, and an allocation fails even though plenty of bytes are free. **Compaction** solves it by moving the live objects together at the start of the heap so that all free memory forms a single block, as the [.NET collector](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals "After marking, .NET compacts surviving objects and updates every reference to them") does.

Moving an object is the dangerous part: every reference to it, in registers, in the stack and in fields of other objects, must change to the new address, and none may be forgotten.

## The `compact` instruction

`compact` is a full collection that also moves objects:

1. **Mark** from the roots, as in `gc`.
2. **Assign new addresses.** The live objects, **in their current address order**, receive consecutive addresses starting at `@0`; each one keeps its size. This is _sliding_ compaction: the relative order never changes.
3. **Update every reference**: references in registers, in stack slots and in the pointer fields of the live objects. `nil` stays `nil`; integers do not change, even if they look like addresses.
4. **Move** each object to its new address with its whole contents: header, fields and string bytes. Garbage disappears.
5. All the remaining memory becomes **a single free block** at the end (none if the heap is full).

In generational mode, `compact` is still a full collection: young survivors age and may be promoted, and the remembered set is rebuilt with the new addresses.

Its line adds `moved=`, the objects whose address changed and the sum of their sizes:

```text
gc <n> compact manual: marked=<objects>/<bytes> freed=<objects>/<bytes> moved=<objects>/<bytes> used=<used>/<heap>
```

In generational mode `promoted=<objects>` appears before `moved=`. `compact` counts as one more collection in `stats`, and it never runs automatically.

```mermaid
---
title: Sliding compaction
---
flowchart LR
  subgraph before["Before"]
    direction LR
    a0["@0 r0"] --- a1["@16 garbage"] --- a2["@40 r2"] --- a3["@56 garbage"] --- a4["@80 r4"] --- a5["@96 free"]
  end
  subgraph after["After"]
    direction LR
    b0["@0 r0"] --- b1["@16 r2"] --- b2["@32 r4"] --- b3["@48 free"]
  end
  before --> after
```

## Example

```text
heap 160
new r0 i
new r1 ii
new r2 i
new r3 ii
new r4 i
mov r1 nil
mov r3 nil
roots
compact
walk
roots
```

```text
roots: r0=@0 r2=@40 r4=@80
gc 1 compact manual: marked=3/48 freed=2/48 moved=2/32 used=48/160
walk: used=48/160
  @0 record 16 [0]
  @16 record 16 [0]
  @32 record 16 [0]
  @48 free 112
roots: r0=@0 r2=@16 r4=@32
```

`@0` does not move, so `moved` counts only the other two. Pointer fields follow the objects:

```text
heap 256
new r0 pi
new r5 ii
new r1 pi
store r0.0 r1
store r0.1 1
new r5 ii
new r2 pi
store r1.0 r2
store r1.1 2
store r2.1 3
mov r1 nil
mov r2 nil
mov r5 nil
compact
walk
peek @8
```

```text
gc 1 compact manual: marked=3/72 freed=2/48 moved=2/48 used=72/256
walk: used=72/256
  @0 record 24 [@24, 1]
  @24 record 24 [@48, 2]
  @48 record 24 [nil, 3]
  @72 free 184
@8: 0000000000000018
```

And the allocation that failed from fragmentation in the free-list stage now fits:

```text
heap 96
new r0 i
new r1 i
new r2 i
new r3 i
new r4 i
new r5 i
mov r0 nil
mov r2 nil
mov r4 nil
gc
compact
free
new r0 pi
walk
```

```text
gc 1 full manual: marked=3/48 freed=3/48 used=48/96
gc 2 compact manual: marked=3/48 freed=0/0 moved=3/48 used=48/96
free: blocks=1 bytes=48 largest=48 @48:48
walk: used=72/96
  @0 record 16 [0]
  @16 record 16 [0]
  @32 record 16 [0]
  @48 record 24 [nil, 0]
  @72 free 24
```

## How to implement it

- Do it in separate passes so that you never read an address that has already been overwritten: first compute every new address, then rewrite references, and finally move the objects.
- Keep the forwarding addresses in a side table indexed by `old address / 8`; the header has no spare room for them.
- Move the objects in increasing address order. The destination is never higher than the source, so moving in that order never overwrites a live object that has not moved yet; still, use a copy that tolerates overlapping ranges ([memmove](ref:overlapping-copy "Copies bytes correctly even when source and destination overlap")).
- Rebuild the free list as one block from the end of the last object, and in generational mode rebuild the remembered set at the end.

## Testing locally

```sh
printf 'heap 128\nnew r3 ii\nnew r0 p\nnew r1 p\nstore r0.0 r1\nstore r1.0 r0\nmov r1 nil\nmov r3 nil\ncompact\nwalk\n' | ./.shipcode/app
```

The cycle moves to `@0` and `@16` and still points to itself.

## Debugging tips

- **A field points to free memory after `compact`:** you updated references after moving, or only rewrote the references of objects that moved; every live object must be scanned.
- **A register keeps the old address:** you forgot the roots; registers and stack also point to objects.
- **A string arrives corrupted:** you copied only the header and fields; copy the whole block according to its size.
- **`moved` counts objects that stayed put:** only those whose address changed count.
- **The remembered set lists old addresses:** rebuild it after moving, with the new addresses.

## Acceptance criteria

- `compact` slides survivors to the start in address order and leaves one free block at the end.
- Pointer fields are rewritten to the new addresses.
- Integers and strings keep their values after moving.
- Register and stack references point to the moved objects.
- A full heap without holes moves nothing and keeps no free block.
- An allocation that fails from fragmentation fits after `compact`.
- A cycle that moves still points to itself.
- After `compact` new objects go to the single free block, and later compactions repeat the process.
- Compacting a heap with no live objects leaves it empty.
- In generational mode `compact` ages survivors and updates the remembered set.
