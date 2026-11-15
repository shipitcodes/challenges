## Where the program holds its references

You already have objects in the heap that can point to each other. A collector cannot ask the program which objects it still needs; it has to deduce it. It starts from the **roots**: the places the running program can read directly without going through another object. In this VM they are the eight registers and a **value stack**.

In this stage you add the stack and an instruction that lists the root set. The next stage will traverse the graph from there.

## The VM stack

The stack holds values, just like the registers: `nil`, integers or references.

- `push <source>` pushes a value. The source can be a register, an integer literal or `nil` (not a field).
- `pop <reg>` removes the top value and stores it in the register.
- `pop` without an operand removes the top value and discards it.

The stack holds at most 256 values. Pushing a 257th stops the program with `stack overflow`; popping from an empty stack stops it with `stack underflow`.

## Precise roots

`roots` prints one line listing every slot that holds a **reference**, in this order: registers `r0` to `r7`, then stack slots from the bottom (`s0`) to the top. Each slot appears as `<slot>=@<address>`, separated by spaces. If no slot holds a reference, it prints `roots: none`.

Slots with `nil` or an integer are not roots, **even when the integer equals the address of an object**. This collector is _precise_: every value carries its type, so it never confuses a number with a pointer. A [conservative collector](https://www.hboehm.info/gc/ "The Boehm-Demers-Weiser collector treats any word that looks like a heap address as a possible pointer") does the opposite and keeps alive anything that looks like an address.

Each slot is listed separately: if the same object is in `r0` and in `s1`, it appears twice. Objects that are only reachable through another object's fields are not roots; they are found while marking.

```mermaid
---
title: Roots are slots, not objects
---
flowchart LR
  r0["r0"] --> A["@0 record"]
  s0["s0 (stack)"] --> B["@16 record"]
  A -- "field 0" --> C["@40 record"]
  r2["r2 = 16 (integer)"] -. "same number, not a pointer" .-> B
```

In the diagram, `r0` and `s0` are roots; `@40` is not a root (it is reached through a field) and `r2` is not either, because it holds an integer.

## Example

```text
heap 128
new r0 i
new r1 ii
push r1
push 7
push nil
push r0
push r1
mov r0 nil
mov r1 nil
roots
```

```text
roots: s0=@16 s3=@0 s4=@16
```

An integer equal to an address is not a root:

```text
heap 128
new r0 i
new r1 i
mov r2 16
mov r1 nil
roots
print r2
```

```text
roots: r0=@0
r2 = 16
```

## How to implement it

- Use the same tagged value type for registers and stack slots.
- A fixed 256-slot array plus a top index is enough, or a [growable array](ref:stack-push "Appends an element at the end of a dynamic array") with an explicit size check.
- Write one function that visits every root in the specified order; `roots` prints them now, and marking will reuse the same visit.

## Testing locally

```sh
printf 'heap 64\nnew r0 i\npush r0\nmov r0 nil\nroots\npop r4\nroots\n' | ./.shipcode/app
```

## Debugging tips

- **Integers listed as roots:** check the value's tag, not whether the number matches an object.
- **Stack in the wrong order:** `s0` is the oldest value (the bottom), not the last one pushed.
- **`roots:` with nothing after it:** an empty set prints `roots: none`.
- **Overflow on the wrong line:** the limit is 256 values; the 257th `push` is the one that fails.

## Acceptance criteria

- Registers that hold references are listed in order.
- An integer equal to an object's address is not a root.
- Stack slots with references are listed from bottom to top after the registers.
- `pop <reg>` moves the top value back into a register.
- `pop` without a register discards the top slot.
- Objects referenced only from fields are not roots.
- The same object is listed once per slot that holds it.
- Without references, `roots` prints `roots: none`.
- `pop` on an empty stack stops with `stack underflow`.
- The 257th `push` stops with `stack overflow`.
- `push` with a field operand is rejected during validation.
