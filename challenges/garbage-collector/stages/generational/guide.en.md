## Most objects die young

You already have a full collector that triggers itself, and you measured that its work grows with **everything** that is alive. Yet most objects die shortly after being created, while the survivors tend to live for a long time: this is the _generational hypothesis_ that runtimes such as [.NET](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals "The .NET collector splits the heap into generations and promotes objects that survive collections") and [V8](https://v8.dev/blog/trash-talk "V8 collects its young generation often and uses a write barrier to remember old-to-young pointers") exploit. A **minor collection** looks only at the young objects, so its cost depends on how many of them survive, not on the size of the whole heap.

In this heap objects do not move between spaces: the generation is a property in the header (its age). The nursery is the set of young objects, wherever they are.

## Generational mode

Two new `heap` options enable it:

- `promote=<P>`, with $1 \le P \le 7$: enables generational mode. Without it, nothing in this stage applies and the previous stages behave the same.
- `nursery=<Y>`, with $1 \le Y \le$ heap size: requires `promote` and enables automatic minor collections (described below).

The `minor` and `remembered` instructions require `promote`; without it they are validation errors, as is `nursery` without `promote`.

## Age and generation

- Every new object has **age 0** (bits 57–59 of the header).
- An object is **young** while its age is below $P$ and **old** when its age equals $P$.
- The age **increases by 1 each time the object survives a collection while it is young**, and only then: neither allocating, nor `store`, nor any other instruction changes it.
- When the age reaches $P$, the object is **promoted**: it is old from then on and its age stays at $P$.

In generational mode, `print` and `walk` add the generation after each object: ` (age <a>)` for young objects and ` (old)` for old ones. `peek` shows the age in the header bits; an object with age 1 has the header `02…`, because $2^{57}$ is `0200000000000000`.

## The write barrier and the remembered set

A minor collection does not traverse old objects. If an old object holds the only pointer to a young one, the collector would never find it, so the program must record it at the moment it is written. That is the job of the **write barrier**:

**When `store` writes into an old object a reference to a young object, the old object enters the remembered set** (if it was not already in it).

| `store` into…  | stored value       | enters the remembered set? |
| -------------- | ------------------ | -------------------------- |
| an old object  | reference to young | yes                        |
| an old object  | reference to old   | no                         |
| an old object  | `nil` or integer   | no                         |
| a young object | anything           | no                         |

`mov`, `push` and `pop` do not touch the remembered set: registers and the stack are roots and are scanned on every collection. Overwriting the field later does not remove anything either: the remembered set only shrinks when a collection rebuilds it.

`remembered` prints the set in increasing address order: `remembered: @<address> @<address>`, or `remembered: none`.

## The minor collection

`minor` runs a minor collection in four steps, **in this order**:

1. **Reachability.** The live young objects are those reachable from:
   - the references in registers and the stack that point to young objects;
   - the pointer fields, pointing to young objects, of every object in the remembered set;

   and, from there, following only pointer fields that lead to young objects. Old objects are neither marked nor traversed.

2. **Freeing.** Every young object that was not reached is freed, whatever its age. Old objects are never freed in a minor collection, even if nobody reaches them. Free space is merged as always.
3. **Aging.** Every surviving young object ages by 1; those that reach $P$ are promoted.
4. **Rebuilding the remembered set.** Afterwards it contains **exactly** the old objects that have at least one pointer field pointing to a young object. This includes objects that were just promoted and still point to young children.

Its line has the same format as the others, with `minor` as the kind and the number of promoted objects:

```text
gc <n> minor manual: marked=<objects>/<bytes> freed=<objects>/<bytes> promoted=<objects> used=<used>/<heap>
```

`marked` counts only young objects (the survivors), and `freed`, only young objects. That is the saving: the old objects cost nothing.

```mermaid
---
title: What a minor collection reaches
---
flowchart LR
  r0["r0 (root)"] --> O1["@0 old"]
  O1 -. "not traversed" .-> Y1["@16 young"]
  RS["remembered set"] --> O2["@40 old"]
  O2 -- "field 0" --> Y2["@56 young: survives"]
  Y2 --> Y3["@80 young: survives"]
  Y4["@96 young, age 2: freed"]
```

If `@16` were reachable only through `@0` and `@0` were not in the remembered set, the barrier would have failed: that is why every old-to-young store must go through it.

## Full collections in generational mode

`gc` (and the automatic collections from `threshold`) remain full collections: they mark from the roots across both generations, without needing the remembered set, and free every unmarked object, young or old. Their survivors follow steps 3 and 4: young survivors age and may be promoted, and the remembered set is rebuilt. In generational mode their line also includes `promoted=`.

## The automatic nursery

With `nursery=Y`, before each allocation of $S$ bytes: if the sum of the sizes of the young objects plus $S$ exceeds $Y$, run a minor collection marked `auto`. Then the `threshold` rule applies as before (if present), so the same allocation can trigger first a minor and then a full collection.

## Example

A parent that is promoted while still pointing to a young child enters the remembered set, and from then on it keeps the child alive:

```text
heap 128 promote=2
new r0 p
minor
new r1 i
store r0.0 r1
mov r1 nil
remembered
minor
remembered
walk
minor
remembered
walk
```

```text
gc 1 minor manual: marked=1/16 freed=0/0 promoted=0 used=16/128
remembered: none
gc 2 minor manual: marked=2/32 freed=0/0 promoted=1 used=32/128
remembered: @0
walk: used=32/128
  @0 record 16 [@16] (old)
  @16 record 16 [0] (age 1)
  @32 free 96
gc 3 minor manual: marked=1/16 freed=0/0 promoted=1 used=32/128
remembered: none
walk: used=32/128
  @0 record 16 [@16] (old)
  @16 record 16 [0] (old)
  @32 free 96
```

- The `store` happens while the parent is young (age 1): there is no barrier and the set stays empty.
- In the second minor, the parent is reachable from `r0`, its child through it; both age and the parent is promoted. Step 4 puts it in the remembered set because it points to a young child.
- In the third, `r0` points to an old object that is not traversed; the child survives thanks to the remembered set, it is promoted, and the set becomes empty.

And a directly rooted object always survives, even at age 0:

```text
heap 128 promote=2
new r0 ii
store r0.0 11
new r1 ii
store r1.0 22
mov r1 nil
minor
walk
```

```text
gc 1 minor manual: marked=1/24 freed=1/24 promoted=0 used=24/128
walk: used=24/128
  @0 record 24 [11, 0] (age 1)
  @24 free 104
```

## How to implement it

- Read and write the age with a shift and a 3-bit mask on the header. Derive "young" and "old" from the age and $P$; do not keep a second copy.
- Implement the barrier inside `store`, after writing the field. A list of addresses with a membership check is enough for the remembered set; print it sorted.
- Parameterize your marking with a "young only" mode instead of writing a second one: same work list, different seeds and a filter on the targets.
- Apply steps 3 and 4 at the end of every collection, minor or full, after freeing.

## Testing locally

```sh
printf 'heap 128 promote=1\nnew r0 p\nminor\nnew r1 i\nstore r0.0 r1\nmov r1 nil\nremembered\nminor\nprint r0\n' | ./.shipcode/app
```

## Debugging tips

- **A rooted object is freed:** you are deciding by age before reachability; first compute what is reachable, then age.
- **A young object reachable only from an old one disappears:** the barrier did not record it, or the minor collection does not use the remembered set.
- **The remembered set lists an old object whose children are already old:** you did not rebuild it after promoting.
- **A recently promoted parent loses its young child in the next minor:** step 4 must also consider the objects promoted in this collection.
- **Ages change after `gc`:** in generational mode full collections also age survivors; check that you apply the same rule.

## Acceptance criteria

- New objects start young with age 0, visible in `print`, `walk` and `peek`.
- A rooted age-0 object survives a minor collection and ages.
- An unreachable young object is freed regardless of its age.
- An object becomes old after surviving $P$ collections, and the next minor no longer marks it.
- Unreachable old objects survive minor collections until a full `gc`.
- Storing a young reference into an old object records it and keeps the target alive.
- A remembered object stays recorded until the next collection even if its field is overwritten.
- Young-to-young, young-to-old, old-to-old and `nil` stores are not remembered.
- Promoting a parent that still points to a young child records it.
- A remembered object keeps its young target alive in a minor collection even if it is unreachable itself.
- Full collections also age and promote young survivors.
- Exceeding the nursery budget runs an automatic minor collection.
- A minor collection marks only young objects; a full one marks everything.
- `minor` without `promote` is rejected during validation.
- `nursery` without `promote` is rejected during validation.
