## The header knows where the pointers are

You already have a heap that places records and strings at exact addresses. Now you give the objects a precise binary layout: a header word that describes the object and fields that store real values in the heap bytes. This metadata is what will let the collector tell, later on, which words are pointers and which are just numbers.

You also add the instructions that move values: `mov` (into registers), `store` (into fields) and `peek` (to read one heap word).

## Words are little-endian

The heap is still a byte array. A **word** is 8 consecutive bytes starting at a multiple of 8, read as an unsigned 64-bit integer in [little-endian](ref:le-bytes "Converts between 8 bytes and a 64-bit integer, least significant byte first") order: the byte at the lowest address is the least significant one. Write words explicitly in that order (shifts or the standard conversions); do not depend on your machine's byte order.

## The header word

Every object starts with one header word at its address:

![Header word bits: size in 0-23, kind in 24-31, count in 32-39, pointer map in 40-55, mark in 56, age in 57-59, zero in 60-63](assets/header-word.svg "The header word, from bit 63 on the left to bit 0 on the right")

| Bits  | Field       | Content                                                                |
| ----- | ----------- | ---------------------------------------------------------------------- |
| 0–23  | size        | total block size in bytes, header included                             |
| 24–31 | kind        | `1` = record, `2` = string                                             |
| 32–39 | count       | record: number of fields; string: length in bytes                      |
| 40–55 | pointer map | bit $40 + i$ is `1` when field $i$ is a pointer (`p`); `0` for strings |
| 56    | mark        | always `0` outside a collection (the marking stage uses it)            |
| 57–59 | age         | `0` for now (the generational stage uses it)                           |
| 60–63 | —           | always `0`                                                             |

$$
\text{header} = \text{size} + 2^{24} \cdot \text{kind} + 2^{32} \cdot \text{count} + 2^{40} \cdot \text{map} + 2^{56} \cdot \text{mark} + 2^{57} \cdot \text{age}
$$

For `new r0 pip`: size 32 (`0x20`), kind 1, count 3, map `101` in binary (fields 0 and 2 are pointers). The word is `0000050301000020`.

## Fields and strings in the heap

- Field $i$ of a record is the word at $\text{address} + 8 + 8i$.
- An integer field stores the value in 64-bit [two's complement](ref:twos-complement "How signed integers map to the same 64 bits"): `-1` is `ffffffffffffffff`.
- A pointer field stores the address of the target object. `nil` is the all-ones word, `ffffffffffffffff`; it can never be an object address because the heap has at most 1048576 bytes.
- A string stores its byte $k$ at $\text{address} + 8 + k$. The padding up to the end of the block is `0`.

## New instructions

`mov <reg> <source>` copies a value into a register. The source can be another register, a field `rS.k`, an integer literal or `nil`. Reading a field gives `nil` or a reference if the field is a pointer, and an integer otherwise.

`store <reg>.<k> <source>` writes field `k` of the object in that register. The source can be a register, an integer literal or `nil` (not another field). A pointer field accepts only `nil` or a reference; an integer field accepts only an integer.

`peek @<address>` prints one heap word as `@<address>: <16 lowercase hexadecimal digits>`. The address must be a multiple of 8 and fall inside an object (its header or payload); the contents of free blocks are not part of the contract.

`print` now also shows integers: `r2 = -12`. Integer literals have an optional `-` followed by digits, and their value must fit in a signed 64-bit integer (−9223372036854775808 to 9223372036854775807). The field index `k` goes from 0 to 15.

## Runtime errors

When an instruction cannot run, the program stops with one of these exact messages, checked in this order:

| Message         | When                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------- |
| `not an object` | `mov … rS.k` or `store rS.k …` and the register does not hold a reference                 |
| `no such field` | the object is a string, or `k` is not smaller than its number of fields                   |
| `type mismatch` | `store` of an integer into a pointer field, or of `nil`/a reference into an integer field |
| `bad address`   | `peek` at an address that is not a multiple of 8 or is not inside an object               |

Validation also rejects malformed operands: integers out of range, a field index above 15, a `store` whose source is a field, or a `peek` without `@`.

## Examples

```text
heap 128
new r0 pip
peek @0
peek @8
peek @16
peek @24
```

```text
@0: 0000050301000020
@8: ffffffffffffffff
@16: 0000000000000000
@24: ffffffffffffffff
```

A string stores its bytes in order, so the first word is read “backwards”:

```text
heap 64
str r0 heap-allocated
peek @0
peek @8
peek @16
print r0
```

```text
@0: 0000000e02000018
@8: 6c6c612d70616568
@16: 000064657461636f
r0 = @0 string 24 "heap-allocated"
```

A pointer field stores the address of its target:

```text
heap 128
new r0 pi
str r1 leaf
store r0.0 r1
store r0.1 7
mov r1 nil
mov r2 r0.0
print r0
print r2
peek @8
```

```text
r0 = @0 record 24 [@24, 7]
r2 = @24 string 16 "leaf"
@8: 0000000000000018
```

An integer register does not become a pointer just because its value looks like an address:

```text
heap 64
new r0 pi
store r0.1 5
print r0
mov r1 16
store r0.0 r1
print r0
```

```text
r0 = @0 record 24 [nil, 5]
error: line 6: type mismatch
```

## How to implement it

- Write two helpers, read word and write word, that convert between 8 heap bytes and a `u64` in little-endian order. Everything else (header, fields, `peek`) goes through them.
- Build the header with shifts and `|`, and read each field back with a shift and a mask. Print it as [zero-padded hexadecimal](ref:hex-format "Formats an unsigned 64-bit integer with a fixed width and leading zeros") (`"%016" PRIx64` in C, `std::format("{:016x}", w)` in C++, `{:016x}` in Rust).
- Represent register values as a tagged union: nil, integer or reference. Never guess the type from the number.
- For `peek`, walk the heap to find the block that contains the address and check that it is an object.

## Testing locally

```sh
printf 'heap 128\nnew r0 pip\npeek @0\npeek @8\n' | ./.shipcode/app
```

## Debugging tips

- **Hex bytes reversed:** you are printing the bytes in memory order instead of the value of the word.
- **Pointer map shifted:** field 0 corresponds to bit 40, not to bit 55.
- **`nil` printed as `@18446744073709551615`:** check for the all-ones word before treating the field as an address.
- **`-9223372036854775808` fails to parse:** its absolute value does not fit in a signed integer; parse the magnitude as unsigned.

## Acceptance criteria

- A record's header word and its initial fields (`nil` and `0`) are exact.
- A string's header and its payload words (little-endian, zero padding) are exact.
- The pointer-map bits follow the order of the layout letters.
- Integer fields store and load two's-complement values, including the 64-bit minimum and maximum.
- A pointer field stores the target address and can be followed with `mov`.
- Storing `nil` writes `ffffffffffffffff`.
- `mov` copies registers, integers and `nil`.
- An integer into a pointer field, or a reference into an integer field, stops with `type mismatch`.
- A field beyond the last one, or any field of a string, stops with `no such field`.
- Access through a register that holds `nil` stops with `not an object`.
- `peek` inside a free block stops with `bad address`.
