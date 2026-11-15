## Your own heap

In this project you build the memory manager of a toy virtual machine: its heap, its allocator and, stage by stage, a garbage collector that marks, sweeps, reuses memory, triggers itself, separates generations and compacts. Everything happens on **one heap**: a byte array you reserve once, where every object has a header and lives at an exact address. Because every track uses the same layout, the same program prints the same addresses in C, C++ and Rust.

In this first stage you reserve the heap, place objects in it, and print what it contains.

## How your program runs

Your program reads a **complete VM program** from standard input: one instruction per line. It works in two phases:

1. **Validation.** Read and validate every line before executing anything. If any line is invalid, print nothing on stdout, write `error: line N: <message>` on stderr (where `N` is the 1-based line number in the input, counting blank and comment lines) and exit with code 1.
2. **Execution.** Execute the instructions in order. Inspection instructions write lines to stdout. If an instruction fails while running (for example, out of memory), stop: everything already printed stays on stdout, write `error: line N: <message>` on stderr and exit with code 1. If every instruction runs, exit with code 0.

Text rules:

- Lines end in `\n` (the last one may lack it). Tokens are separated by one or more spaces or tabs; leading and trailing spaces do not matter.
- Blank lines and lines whose first token starts with `#` are ignored.
- Every output line ends in `\n`. Numbers are printed in decimal, with no leading zeros.

The unfinished starter reads the input and always exits with `error: implementa ...` and code 1: every test fails until you implement this stage.

## The heap and the registers

The first instruction of the program must be `heap <bytes>`, and it appears only once. The size is a multiple of 8 between 16 and 1048576. It reserves an array of that many bytes; an **address** is a byte offset inside it, written as `@<offset>` (`@0` is the first byte). Later stages add `name=value` options after the size; until then you can treat any extra token as an error.

The VM has eight registers, `r0` through `r7`. Each one holds a value: `nil` (all of them start that way), an integer, or a **reference** to an object.

## Objects and their size

Every object starts with an **8-byte header** (one word) followed by its payload. Allocations always measure a multiple of 8, so every address is too.

| Instruction          | Creates                                                                                                             | Size                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `new <reg> <layout>` | a **record** whose fields are described by `layout`: 1 to 16 letters, `p` (pointer) or `i` (integer)                | $8 + 8 \cdot \text{fields}$                   |
| `str <reg> <text>`   | a **string** with the bytes of `text`: 1 to 255 ASCII characters between `!` (33) and `~` (126), except `"` and `\` | $8 + 8 \cdot \lceil \text{length} / 8 \rceil$ |

Each field takes one 8-byte word. Pointer fields start as `nil` and integer fields as `0`. A string reserves whole words: `"hi"` (2 bytes) occupies 16 and `"ninechars"` (9 bytes) occupies 24.

$$
\text{size}(\texttt{"ninechars"}) = 8 + 8 \cdot \left\lceil \tfrac{9}{8} \right\rceil = 24
$$

The destination register receives the reference to the new object. The previous contents of the register are simply overwritten: until there is a collector, nothing is ever freed.

## Allocation policy

The free memory forms a **free list** sorted by address. When the heap is reserved, the list has a single block covering the whole array. To allocate $S$ bytes:

1. Take the **first** free block (lowest address) whose size is at least $S$ (_first fit_).
2. The object starts at the beginning of that block.
3. If the block was larger, the rest stays free, starting right after the object.
4. If no block fits, execution stops with `error: line N: out of memory`.

In this stage nothing is freed, so the free list always has at most one block and objects end up one after another. You may start with a bump pointer, but the rule above is the contract; it starts to matter when the collector frees memory.

The rest of this project uses the term [heap](https://sourceware.org/glibc/wiki/MallocInternals "glibc describes its heap as chunks with a size header and free lists; ours is a simplified version") in the same sense as `malloc` allocators: blocks with a header that can be walked one after another.

## Inspection instructions

`print <reg>` prints the register:

```text
r1 = nil
r2 = 42
r0 = @0 record 24 [nil, 0]
r3 = @24 string 16 "gc"
```

An object is described as `@<address> <kind> <size>` followed by its contents: a record lists its fields between brackets separated by `, ` (`nil`, `@<address>` for a reference, or the integer); a string shows its text between double quotes. In this stage registers only hold `nil` or references; integers appear in the next one.

`walk` walks the heap in address order. The first line is `walk: used=<used bytes>/<heap size>` and each block follows indented with two spaces: objects use the description above and free blocks print as `@<address> free <size>`. The blocks cover the whole heap without gaps.

## Complete example

```text
heap 256
new r0 p
new r1 iii
new r2 pipi
str r3 gc
walk
print r2
print r3
```

```text
walk: used=104/256
  @0 record 16 [nil]
  @16 record 32 [0, 0, 0]
  @48 record 40 [nil, 0, nil, 0]
  @88 string 16 "gc"
  @104 free 152
r2 = @48 record 40 [nil, 0, nil, 0]
r3 = @88 string 16 "gc"
```

Out of memory keeps the earlier output:

```text
heap 88
new r0 pip
new r1 pip
walk
new r2 pip
print r2
```

```text
walk: used=64/88
  @0 record 32 [nil, 0, nil]
  @32 record 32 [nil, 0, nil]
  @64 free 24
error: line 5: out of memory
```

The last line goes to stderr and the exit code is 1. The free block has 24 bytes and the record needs 32.

## Validation errors

A line is invalid, and nothing is executed, when:

- the first instruction is not `heap`, or `heap` appears again;
- the heap size is not a multiple of 8 or is outside 16–1048576;
- the instruction does not exist or has the wrong number of operands;
- a register is not `r0`–`r7`;
- a layout is empty, has more than 16 letters or a letter other than `p`/`i`;
- a text is longer than 255 characters or contains a character that is not allowed.

The message after `error: line N:` is free-form; the tests only check that prefix. Runtime errors, on the other hand, have exact messages: in this stage, `out of memory`.

## How to implement it

- [Read the whole input](ref:read-input "Reads standard input until end of file") and parse it into a list of instructions (each with its line number) before reserving the heap. That way a syntax error never produces partial output.
- Reserve the heap as one [zero-filled byte buffer](ref:byte-array "A contiguous block of bytes that starts at zero") (`calloc` in C, `std::vector<std::uint8_t>` in C++, `vec![0u8; n]` in Rust). Objects, headers and fields must live inside it: the next stage reads them back word by word.
- Store the object size in its header right away. With the size you can step from one block to the next (`address += size`), which is all `walk` needs. The exact header bits come in the next stage.
- Keep a separate list or table of free blocks for now; it only needs to cover the end of the heap.

## Testing locally

Build with the `build` command in `shipcode.yml` and send a program on stdin:

```sh
printf 'heap 64\nnew r0 pi\nprint r0\nprint r1\nwalk\n' | ./.shipcode/app
echo "exit=$?"
```

Then run `shipcode test`. Every later stage reruns these tests, so keep them passing.

## Debugging tips

- **Addresses off by 8:** you forgot the header, or a string used its exact length instead of rounding up to whole words.
- **Output appears before a syntax error:** you are executing while you parse; validate everything first.
- **Wrong line number:** count blank lines and comments too.
- **`walk` misses the final free block or prints a zero-size one:** after an exact fit there is no free block left.

## Acceptance criteria

- The first object goes to `@0` and the rest of the heap appears as one free block.
- Consecutive objects are placed back to back according to their size.
- String sizes round up to a multiple of 8.
- A 16-field record occupies 136 bytes.
- When allocations fill the heap exactly, `walk` shows no free block.
- Overwriting a register frees nothing.
- Out of memory stops execution with `error: line N: out of memory`, exit 1, keeping earlier output.
- Comments, blank lines, tabs and repeated spaces are ignored.
- A syntax error on a later line produces no output at all.
- Programs with a heap size that is not a multiple of 8, without `heap` first, with a register outside `r0`–`r7`, with 17 fields or with a `"` in a string are rejected with `error: line N:`.
