## Bencode Containers: Lists and Dictionaries

Beyond scalars, Bencode supports nested collections: ordered lists and string-keyed dictionaries.

### Mental Model: Container Delimiters

- **Lists (`l...e`)**: Starts with `l`, followed by sequential Bencode elements, closed by `e`.
  - Example: `"li1ei2ee"` -> `[1, 2]`
- **Dictionaries (`d...e`)**: Starts with `d`, alternating string keys and values, closed by `e`.
  - Example: `"d3:cow3:mooe"` -> `{"cow": "moo"}`

### Your Goal in this Stage

Build a full recursive Bencode parser handling arbitrarily nested lists and dictionaries.

#### Input Format

```json
{
  "op": "bdecode",
  "data": "d3:cow3:moo4:spamli1ei2eee"
}
```

#### Output Format

```json
{
  "value": {
    "cow": "moo",
    "spam": [1, 2]
  },
  "consumed": 26
}
```

### Step-by-Step Implementation Guide

1. **Recursive parser**: `parseValue(data, offset)`:
   - Route on first character (`i`, digit, `l`, `d`).
   - For `l`: consume until `e`, aggregating items into an array.
   - For `d`: consume alternating keys and values until `e`, populating an object.
2. **Output**: Return parsed native structure and total consumed count.

### Acceptance Criteria

- ✅ Decodes deeply nested lists and dictionaries.
- ✅ Correctly calculates consumed character bounds.
