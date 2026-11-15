## Reachable means alive

You already know the roots, and each object's header says which of its fields are pointers. An object is **alive** if the program can still reach it: it is directly in a root, or a live object points to it. Everything else is garbage, even if it points to other objects or forms a cycle. This is the idea behind every [tracing collector](https://go.dev/doc/gc-guide "Go's collector guide explains marking from the roots and why unreachable objects are garbage").

In this stage you implement the **mark** phase and show its result without freeing anything yet.

## The `mark` instruction

`mark` computes the set of objects reachable from the roots and prints one line:

```text
mark: marked=<objects>/<bytes> @<address> @<address> ...
```

- `<objects>` and `<bytes>` are the number of marked objects and the sum of their sizes.
- The addresses of the marked objects follow in increasing order, each preceded by a space. With nothing reachable the line is `mark: marked=0/0`.

Rules:

1. The starting points are the references in the registers and the stack (the same ones `roots` lists).
2. From a marked record, follow **only the pointer fields** (bits of the pointer map) that are not `nil`. Integer fields are never followed, even if their value equals an address. Strings have no pointers.
3. Each object is marked once, even if it is reached through several paths or belongs to a cycle.
4. `mark` frees nothing and changes nothing: when it finishes, clear the marks so that every header (bit 56) is `0` again.

## The work list

Mark with an explicit work list instead of recursion: a real heap can hold lists of millions of nodes, and recursing once per object would overflow the call stack.

```mermaid
---
title: Marking with a work list
---
flowchart TD
  start["Push every root reference that is not marked yet, marking it"] --> loop{"Is the list empty?"}
  loop -- "no" --> pop["Pop an object"]
  pop --> scan["For each pointer field that is not nil"]
  scan --> check{"Is the target marked?"}
  check -- "no" --> push["Mark it and push it"]
  check -- "yes" --> scan
  push --> scan
  scan -- "no fields left" --> loop
  loop -- "yes" --> done["Every marked object is reachable"]
```

Marking an object _when you push it_ guarantees that no object enters the list twice, so cycles terminate. Use the header's mark bit or a side table indexed by `address / 8`; either works, as long as the marks are clear afterwards.

## Example

```text
heap 256
new r0 pi
new r1 pi
store r0.0 r1
new r1 pi
mov r2 r0.0
store r2.0 r1
new r1 ii
mov r1 nil
mov r2 nil
roots
walk
mark
```

```text
roots: r0=@0
walk: used=96/256
  @0 record 24 [@24, 0]
  @24 record 24 [@48, 0]
  @48 record 24 [nil, 0]
  @72 record 24 [0, 0]
  @96 free 160
mark: marked=3/72 @0 @24 @48
```

`@72` is garbage: nobody points to it. An integer field equal to an address does not keep anything alive:

```text
heap 128
new r0 ip
new r1 i
store r0.0 24
mov r1 nil
mark
```

```text
mark: marked=1/24 @0
```

## How to implement it

- Reuse the root visit from the previous stage to seed the list.
- Size the work list by the maximum number of objects (`heap size / 16` is enough: the smallest object takes 16 bytes).
- Collect the result by walking the heap in address order and keeping the marked objects; that gives you the order and the byte count for free.
- Clear the marks in that same walk.

## Testing locally

```sh
printf 'heap 64\nnew r0 p\nstore r0.0 r0\nmark\nmov r0 nil\nmark\n' | ./.shipcode/app
```

The first `mark` finds the self-referencing object; the second finds nothing.

## Debugging tips

- **Infinite loop with cycles:** you mark when you pop instead of when you push, or you do not check the mark before pushing.
- **Objects counted twice:** same cause; an object reachable through two paths must be pushed only once.
- **Garbage appears as marked:** you are following integer fields; consult the pointer map.
- **The second `mark` differs from the first without changes in between:** you did not clear the marks.

## Acceptance criteria

- Marking follows pointer fields transitively and skips garbage.
- A reachable cycle is marked once; an unreachable one is not.
- Objects held only on the stack are traced.
- An integer field equal to an address is not followed.
- An object reachable through two paths is counted once.
- Strings referenced from fields are marked.
- `mark` frees nothing and leaves the headers unchanged.
- Without roots, `mark` prints `mark: marked=0/0`.
- Dropping a root shrinks the next mark.
- A 300-node list is fully marked.
