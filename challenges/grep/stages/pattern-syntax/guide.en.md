## Basic Regular Expressions: Anchors and Character Classes

The signature capability of `grep` is Regular Expressions (Regex). In this stage, you will support start/end anchors (`^`, `$`) and character classes with ranges (`[A-Z]`, `[0-9]`).

### Mental Model: Pattern Matching Syntax

- **Start Anchor (`^`)**: Matches the start of the line.
- **End Anchor (`$`)**: Matches the end of the line.
- **Character Classes (`[...]`)**: Matches any single character in the set or range (e.g. `[A-C]`).
- **Example**: `^[A-C][0-9]$` strictly matches 2-character strings where char 1 is A-C and char 2 is a digit (e.g. `"A1"` matches; `"A1x"` or `"D2"` fail).

### Your Goal in this Stage

Parse `pattern` with your own matcher and test each line.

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

### Build the pattern engine

Implement matching without the language's regex library. Separate pattern parsing from line traversal. Recognize literals, dot, range classes, and anchors; represent each element as a character predicate. Reject unclosed classes and reversed ranges. `^` constrains the start; `$` requires the end of the line. Without a start anchor, try positions from left to right. Preserve the earlier `i`, `v`, and `n` flags. Dot excludes newlines; input is already processed line by line.

Debug a literal first, then a class, then anchors. Distinguish this mode's metacharacters from the earlier literal-search behavior.

### Acceptance Criteria

- ✅ Supports anchors `^` and `$`.
- ✅ Evaluates character classes and range expressions.
- ✅ Interoperates with existing flags.
