## Basic Regular Expressions: Anchors and Character Classes

The signature capability of `grep` is Regular Expressions (Regex). In this stage, you will support start/end anchors (`^`, `$`) and character classes with ranges (`[A-Z]`, `[0-9]`).

### Mental Model: Pattern Matching Syntax

- **Start Anchor (`^`)**: Matches the start of the line.
- **End Anchor (`$`)**: Matches the end of the line.
- **Character Classes (`[...]`)**: Matches any single character in the set or range (e.g. `[A-C]`).
- **Example**: `^[A-C][0-9]$` strictly matches 2-character strings where char 1 is A-C and char 2 is a digit (e.g. `"A1"` matches; `"A1x"` or `"D2"` fail).

### Your Goal in this Stage

Compile `pattern` as a regular expression and test lines against it.

#### Input Format

```json
{
  "op": "search",
  "pattern": "^[A-C][0-9]$",
  "text": "A1\nD2\nC9x\n"
}
```

#### Output Format

```json
{
  "matches": ["A1"],
  "exit": 0
}
```

### Step-by-Step Implementation Guide

1. **Compile regex**: Instantiate a regex from `pattern` with appropriate flags.
2. **Test each line**: Use `regex.test(line)`.
3. **Respect active flags**: Honor `"i"`, `"v"`, and `"n"`.
4. **Emit output**: Print JSON object to stdout.

### Acceptance Criteria

- ✅ Supports anchors `^` and `$`.
- ✅ Evaluates character classes and range expressions.
- ✅ Interoperates with existing flags.
