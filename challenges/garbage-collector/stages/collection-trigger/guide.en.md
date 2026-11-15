## The allocator decides when to collect

You already have a collector and an allocator that reuses its holes, but someone still has to write `gc` by hand. In a real runtime the program never asks: the allocator itself starts a collection when the heap is under pressure. In this stage you add that trigger and the counters needed to measure what each collection costs.

## The `threshold` option

The `heap` line now accepts options after the size, written as `name=value`, each at most once and in any order. The first one is:

```text
heap <bytes> threshold=<T>
```

`T` is an integer between 1 and the heap size. With it, every allocation (`new` or `str`) of $S$ bytes follows this rule:

1. If $\text{used} + S > T$, **or** no free block measures at least $S$, run a full collection and print its line with `auto` instead of `manual`.
2. Then allocate by first fit. If no block fits even after the collection, stop with `out of memory`.

There is at most one automatic collection per allocation. Reaching exactly $T$ does not collect: only exceeding it. Without `threshold` there are no automatic collections, exactly as in the previous stages.

The allocation has not finished while that collection runs: **the destination register still holds its previous value and is a root**. In `new r0 ii`, the object `r0` pointed to survives the collection that this very instruction triggers; it only becomes garbage once `r0` receives the new reference.

An unknown option, a repeated one, or a `threshold` outside its range is a validation error.

## Measuring collections

A pause grows with the work the collector does: every marked object is visited and its fields are scanned, and the sweep walks the heap. Wall-clock time depends on the machine, so this project measures work instead: objects and bytes marked and freed. [Go](https://go.dev/doc/gc-guide#GOGC "GOGC sets how much the heap may grow over live data before the next collection: more memory, less CPU") makes the same decision explicit with its `GOGC` setting.

`stats` prints the running totals on one line:

```text
stats: allocated=<objects>/<bytes> collections=<n> marked=<objects>/<bytes> freed=<objects>/<bytes> used=<used>/<heap>
```

- `allocated`: successful allocations since the start and the sum of their sizes.
- `collections`: collections of any kind, manual or automatic.
- `marked` and `freed`: the sum of those fields over every collection.
- `used`: bytes in use right now.

The `mark` instruction is not a collection and does not change these counters.

## The central trade-off

The two `*-threshold-workload` tests run the same program, which keeps three objects alive and creates two temporary objects per round, with two different thresholds:

| Threshold | Collections | Marked bytes | Bytes in use at the end |
| --------- | ----------- | ------------ | ----------------------- |
| 160       | 11          | 1056         | 120                     |
| 480       | 1           | 96           | 264                     |

```chart
type: bar
title: Bytes marked by the same program
unit: bytes
threshold=160: 1056
threshold=480: 96
```

The low threshold keeps the heap small but repeats the same marking work over and over; the high one marks less and lets more garbage accumulate. Every real runtime picks a point on that curve.

## Example

```text
heap 256 threshold=64
new r0 i
new r1 ii
mov r1 nil
new r2 ii
walk
new r3 i
walk
```

```text
walk: used=64/256
  @0 record 16 [0]
  @16 record 24 [0, 0]
  @40 record 24 [0, 0]
  @64 free 192
gc 1 full auto: marked=2/40 freed=1/24 used=40/256
walk: used=56/256
  @0 record 16 [0]
  @16 record 16 [0]
  @32 free 8
  @40 record 24 [0, 0]
  @64 free 192
```

`new r2 ii` brings `used` to exactly 64 and does not collect. `new r3 i` would bring it to 80 > 64: it collects first, frees `@16` and reuses it.

The destination register is still a root during the collection:

```text
heap 256 threshold=48
new r0 ii
new r0 ii
new r0 ii
print r0
walk
```

```text
gc 1 full auto: marked=1/24 freed=1/24 used=24/256
r0 = @0 record 24 [0, 0]
walk: used=48/256
  @0 record 24 [0, 0]
  @24 record 24 [0, 0]
  @48 free 208
```

The third `new` collects while `r0` still points to `@24`: `@24` survives and `@0` is reused. `@24` is garbage now, and the next collection will reclaim it.

## How to implement it

- Put the trigger in a single place, the allocation function, before searching for a block. `new` and `str` must both go through it.
- Write the result into the register only after the allocation succeeds.
- Keep the counters in the collection function itself so that manual and automatic collections update them the same way.

## Testing locally

```sh
printf 'heap 64 threshold=48\nnew r0 pi\nnew r1 pi\nnew r2 ii\n' | ./.shipcode/app
echo "exit=$?"
```

The third allocation collects, frees nothing, and fails with `out of memory`.

## Debugging tips

- **A collection is missing exactly at the threshold:** the condition is "greater than", not "greater than or equal to".
- **The previous object in the destination register is freed:** you wrote the register before allocating.
- **No collection on fragmentation:** the trigger also fires when no block fits, even below the threshold.
- **`collections` does not match the `gc` lines:** count manual and automatic collections in the same place.

## Acceptance criteria

- Exceeding the threshold runs an automatic collection before allocating; reaching it exactly does not.
- The destination register still roots its previous object during the triggered collection.
- When no block fits, a collection runs even below the threshold.
- Out of memory is reported after the automatic collection fails to make room.
- When live data exceeds the threshold, every allocation collects.
- `stats` accumulates allocations and manual and automatic collections.
- The same workload with a small threshold collects many times and marks more bytes.
- With a large threshold it collects less and keeps more bytes in use.
- Without `threshold` the heap fills and runs out of memory with no collection.
- A threshold larger than the heap is rejected during validation.
