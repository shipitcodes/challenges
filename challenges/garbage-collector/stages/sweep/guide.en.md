## Freeing what nobody can reach

You already compute which objects are reachable. Now you turn that knowledge into free memory: after marking, the **sweep** walks the heap and returns every unmarked object to the free memory. Mark plus sweep is a complete collector, the same pair of phases [V8](https://v8.dev/blog/trash-talk "V8's collector marks live objects, then sweeps dead ones into free lists") still uses for its old generation.

## The `gc` instruction

`gc` runs a **full collection**:

1. **Mark** from the roots, exactly like `mark`.
2. **Sweep** the heap in address order:
   - every unmarked object is freed;
   - every marked object keeps its address and contents, and its mark is cleared;
   - each run of consecutive free space (freed objects plus free blocks that were already there) becomes **a single free block**.
3. Print one line:

```text
gc <n> full manual: marked=<objects>/<bytes> freed=<objects>/<bytes> used=<used>/<heap>
```

- `<n>` numbers the collections of the run, starting at 1.
- `marked` counts the objects that survive; `freed`, the objects that were reclaimed; both with the sum of their sizes.
- `used` is the number of bytes in use after the collection.

The words `full` and `manual` are part of the format: later stages add other kinds of collection (`minor`, `compact`) and collections triggered by the allocator (`auto`). The generational and compaction stages also add fields to this line, but only in their own modes; for the programs in this stage the line is exactly the one above.

After any collection **there are never two adjacent free blocks**. That invariant is what makes the freed memory useful again.

## Example

```text
heap 128
new r0 i
new r1 i
new r2 i
new r3 i
new r4 i
mov r1 nil
mov r2 nil
mov r3 nil
gc
walk
```

```text
gc 1 full manual: marked=2/32 freed=3/48 used=32/128
walk: used=32/128
  @0 record 16 [0]
  @16 free 48
  @64 record 16 [0]
  @80 free 48
```

The three dead objects become one 48-byte block. If the dead objects touch the free space at the end, they merge with it as well:

```text
heap 96
new r0 i
new r1 ii
new r2 i
mov r1 nil
mov r2 nil
gc
walk
```

```text
gc 1 full manual: marked=1/16 freed=2/40 used=16/96
walk: used=16/96
  @0 record 16 [0]
  @16 free 80
```

A cycle that nobody reaches is freed whole; reference counting could not free it.

## How to implement it

- Walk the heap block by block (`address += size`) and keep the start of the current free run. When you reach a survivor, close the run as one free block; when you reach the end of the heap, close the last one.
- Update the byte counter `used` as you free objects.
- Free blocks need some representation that lets you keep walking the heap: you can write their size in their first word or keep them in your free list. Their contents are not part of the contract.
- Do not touch survivors other than clearing their mark: same address, same fields.

## Testing locally

```sh
printf 'heap 64\nnew r0 p\nnew r1 p\nstore r0.0 r1\nstore r1.0 r0\nmov r0 nil\nmov r1 nil\ngc\nwalk\n' | ./.shipcode/app
```

## Debugging tips

- **Two consecutive `free` lines in `walk`:** the sweep is not merging runs, or forgets the free block that was already at the end.
- **A survivor changes after `gc`:** the sweep is writing over live objects, or you did not clear its mark (check with `peek`).
- **The second `gc` frees nothing it should:** marks left over from the first collection make garbage look alive.
- **`used` is wrong after several collections:** subtract only the objects freed in this collection.

## Acceptance criteria

- `gc` frees an unreachable object and prints the collection line.
- Adjacent dead objects become one free block.
- Dead objects at the end merge with the trailing free block.
- Survivors keep addresses and contents.
- An unreachable cycle is reclaimed.
- When nothing is reachable, the whole heap becomes one free block.
- Successive collections are numbered and free only the new garbage.
- Objects released by `pop` are freed.
- Survivor headers are unchanged after `gc` (the mark bit is clear).
