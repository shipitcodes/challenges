## Heap Allocation and Memory Alignment

A Garbage Collector oversees a contiguous chunk of memory known as the **Heap**. In this stage, you will implement a sequential bump allocator that enforces word alignment.

### Mental Model: Alignment and Sequential Allocation

- **Memory Alignment (`alignment`)**: Memory accesses are optimized when byte offsets are word multiples (e.g. 8 bytes). If an object requests 5 bytes with 8-byte alignment, 8 bytes are reserved:
  `alignedSize = Math.ceil(requested / alignment) * alignment`
- **Bump Allocation**: An allocation pointer starts at byte 0, granting contiguous slices `[startOffset, alignedSize]`.
- **Remaining Free Space**: Any residual space between the current offset and `heapBytes` forms the free block `[[freeStart, freeSize]]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "allocate"`, `heapBytes`, `requests`, and `alignment`. Output allocated `blocks` and the remaining `free` space.

#### Input Format

```json
{
  "op": "allocate",
  "heapBytes": 32,
  "requests": [5, 8],
  "alignment": 8
}
```

#### Output Format

```json
{
  "blocks": [
    [0, 8],
    [8, 8]
  ],
  "free": [[16, 16]]
}
```

### Step-by-Step Implementation Guide

1. **Validation**: Check `op === "allocate"` and valid parameters.
2. **Iterate requests**:
   - Align requested size to next multiple of `alignment`.
   - If allocation exceeds `heapBytes`, exit with stderr `error`.
   - Append `[currentOffset, alignedSize]` to `blocks`.
   - Advance `currentOffset`.
3. **Compute free block**: Record remaining interval up to `heapBytes`.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Correctly aligns sizes upwards.
- ✅ Computes sequential offsets and free memory interval.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
