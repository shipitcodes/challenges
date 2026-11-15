## Reusing the holes

You already have a collector that leaves free blocks between live objects. A collector is only useful if those holes are **reused**: the next allocations must land in them instead of always growing at the end. In this stage the allocation policy defined in the first stage becomes visible, and you add an instruction to inspect the free list.

## First fit with splitting

The rule has not changed since the first stage; now there are several blocks to choose from. The free list is sorted by address, and to allocate $S$ bytes:

1. Choose the **first** free block (lowest address) whose size is at least $S$. Larger blocks further along are not considered, even if they fit better.
2. Place the object at the start of that block.
3. If the block measured $B > S$, the remainder of $B - S$ bytes stays free starting at $\text{address} + S$, right after the object.
4. If no block measures at least $S$, the program stops with `out of memory`.

Every object takes at least 16 bytes (header plus one word), so an **8-byte remainder can hold no object**. It stays as a fragment until a collection merges it with a free neighbour.

This is the classic policy of allocators that [split and merge blocks](https://sourceware.org/glibc/wiki/MallocInternals "glibc splits a free chunk to serve a request and merges neighbouring free chunks") (_split_ and _coalesce_). The sweep of the previous stage already merges neighbours; first fit takes care of splitting.

## The `free` instruction

`free` prints the free list in address order on a single line:

```text
free: blocks=<n> bytes=<total> largest=<largest> @<address>:<size> ...
```

`blocks` is the number of free blocks, `bytes` their sum and `largest` the size of the largest one. Each block follows as ` @<address>:<size>`. With no free memory the line is `free: blocks=0 bytes=0 largest=0`.

## Fragmentation

Free memory can be plentiful and still useless. An allocation fails when no single block reaches $S$, even if `bytes` adds up to more:

$$
\text{fragmentation} = 1 - \frac{\text{largest}}{\text{bytes}}
$$

With three 16-byte holes, `bytes` is 48 but `largest` is 16: fragmentation of 2/3, and a 24-byte object does not fit. The collector cannot help, because the holes are not adjacent; the final stage, compaction, solves exactly this.

## Examples

The lowest hole wins:

```text
heap 160
new r0 i
new r1 ii
new r2 i
new r3 ii
new r4 i
mov r1 nil
mov r3 nil
gc
free
new r5 ii
free
walk
```

```text
gc 1 full manual: marked=3/48 freed=2/48 used=48/160
free: blocks=3 bytes=112 largest=64 @16:24 @56:24 @96:64
free: blocks=2 bytes=88 largest=64 @56:24 @96:64
walk: used=72/160
  @0 record 16 [0]
  @16 record 24 [0, 0]
  @40 record 16 [0]
  @56 free 24
  @80 record 16 [0]
  @96 free 64
```

Enough free bytes, but no block large enough:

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
free
new r0 ii
print r0
```

```text
gc 1 full manual: marked=3/48 freed=3/48 used=48/96
free: blocks=3 bytes=48 largest=16 @0:16 @32:16 @64:16
error: line 13: out of memory
```

## How to implement it

- Keep the free blocks in address order, either in a separate list or written into the free blocks themselves (size in the first word). With the address order, first fit is a linear scan.
- When splitting, update the block in place: its start moves forward by $S$ and its size shrinks by $S$. If the size reaches 0, remove it from the list.
- The sweep must leave the list consistent with the heap: if you keep a separate list, rebuild it from the runs the sweep closes.

## Testing locally

```sh
printf 'heap 128\nnew r0 i\nnew r1 ii\nnew r2 i\nmov r1 nil\ngc\nnew r3 ii\nprint r3\nfree\n' | ./.shipcode/app
```

`r3` must reuse address `@16`.

## Debugging tips

- **The new object goes to the end of the heap:** you are still using a bump pointer; walk the free list from the lowest address.
- **The remainder appears before the object:** the object always occupies the start of the block.
- **An 8-byte block disappears:** a fragment is still free memory; it must appear in `walk` and `free` until it merges.
- **An allocation succeeds with `largest` smaller than the size:** you are comparing against the free total instead of each block.

## Acceptance criteria

- A freed block is reused at the same address.
- First fit takes the lowest-address hole that fits.
- First fit skips holes that are too small.
- Allocating into a larger hole leaves the remainder right after the object.
- An 8-byte remainder cannot hold any object.
- Two merged holes fit an object that neither could hold alone.
- Enough free bytes but no large-enough block is out of memory.
- Memory is reused across several collect-and-allocate rounds without the heap growing.
- `free` describes a fresh heap and a full heap correctly.
