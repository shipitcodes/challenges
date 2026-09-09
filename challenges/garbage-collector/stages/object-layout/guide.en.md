## Object Layout and Pointer Offsets

Objects on the heap comprise an object header storing GC metadata followed by the payload fields.

### Mental Model: Headers and Reference Offsets

- **Header (`headerBytes`)**: Spans one machine word (`wordBytes`, 8 bytes on 64-bit platforms).
- **Payload (`payloadBytes`)**: Each field occupies one word:
  `payloadBytes = fields.length * wordBytes`
- **Pointer Offsets (`pointerOffsets`)**: Offsets from the start of the object pointing to heap references (`"ref"` fields):
  - Field 0 sits at offset `wordBytes`.
  - Field $i$ sits at offset `wordBytes + i * wordBytes`.
  - Offsets are recorded only for fields of type `"ref"`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "layout"`, object `type`, `fields`, and `wordBytes`. Compute `headerBytes`, `payloadBytes`, and `pointerOffsets`.

#### Input Format

```json
{
  "op": "layout",
  "type": "pair",
  "fields": ["ref", "int"],
  "wordBytes": 8
}
```

#### Output Format

```json
{
  "headerBytes": 8,
  "payloadBytes": 16,
  "pointerOffsets": [8]
}
```

### Step-by-Step Implementation Guide

1. **Header size**: `headerBytes = wordBytes`.
2. **Payload size**: `payloadBytes = fields.length * wordBytes`.
3. **Map pointer offsets**: Loop through `fields`. If `"ref"`, record `headerBytes + i * wordBytes`.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Sizes header to single machine word.
- ✅ Sizes payload based on field count.
- ✅ Discovers pointer offsets for GC tracing.
