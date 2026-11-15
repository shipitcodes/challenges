## Control flow: `if`, `else`, and `while`

Your parser already handles expressions, `let`, assignments, and blocks. Now you add the statements that decide **what** runs and **how many times**: conditionals and loops. With them the syntax of the main program is complete; stage 5 adds functions.

### Syntax

```text
if CONDITION { ... }
if CONDITION { ... } else { ... }
if CONDITION { ... } else if OTHER { ... } else { ... }
while CONDITION { ... }
```

- The condition is any expression. Parentheses are not required: `if (a && b) {}` is valid because `(a && b)` is a parenthesised expression, which disappears from the tree.
- Braces around the body are **mandatory**, as in Rust or Go. That removes the _dangling else_ ambiguity.
- After `else` comes a block or **another `if`**. An `else if` chain is an `if` inside the else branch.

### How they print

They follow the block indentation rule: the first line holds the keyword and the condition; the branches go below with two more spaces; the final `)` is appended to the last line.

| Statement               | Form                                      |
| ----------------------- | ----------------------------------------- |
| `if c { A } else { B }` | `(if c` / then branch / else branch / `)` |
| `if c { A }`            | `(if c` / then branch / `)`               |
| `while c { A }`         | `(while c` / body / `)`                   |

```text
ast
if n < 0 {
  print -1;
} else if n == 0 {
  print 0;
} else {
  print 1;
}
```

```text
(if (< n 0)
  (block
    (print (- 1)))
  (if (== n 0)
    (block
      (print 0))
    (block
      (print 1))))
```

The else branch of the first `if` is the second `if`, printed with the same indentation as the then branch. A loop:

```text
ast
let i = 0;
while i < 3 {
  i = i + 1;
}
```

```text
(let i _ 0)
(while (< i 3)
  (block
    (assign i (+ i 1))))
```

### New errors

| Input                   | Diagnostic                                      |
| ----------------------- | ----------------------------------------------- |
| `if x print x;`         | `1:6: error: expected '{', found 'print'`       |
| `if x {} else print 1;` | `1:14: error: expected '{', found 'print'`      |
| `else {}`               | `1:1: error: expected expression, found 'else'` |
| `while {}`              | `1:7: error: expected expression, found '{'`    |

`else` without `if` starts no statement, so it falls into the expression case. In `while {}` the condition is missing: `{` cannot start an expression.

### How to implement it

1. In `statement()`, add the `if` and `while` cases. After the condition, call the same `block()` function you already use.
2. For `else`, decide with a single token: if `if` follows, recursively parse another `if`; otherwise require a block.
3. Reuse the block printer: the only new part is the first line with the condition.

### Test locally

```sh
printf 'ast\nif ready { print 1; }\n' | node src/index.ts
```

It must print three lines: `(if ready`, `  (block`, and `    (print 1)))`.

### When something fails

- **The condition swallows the block**: if your expression parser treated `{` as the start of something, this would break; in Mini `{` never starts an expression.
- **`else if` appears inside a `(block`**: the else branch must be the `if` node itself, not a block containing it.
- **Wrong indentation in long chains**: each level adds exactly two spaces relative to its parent.

### Acceptance criteria

- ✅ Prints `if` with both branches and without an else branch.
- ✅ Nests `else if` as an `if` inside the else branch.
- ✅ Prints a `while` loop with its body.
- ✅ Indents control flow nested in loops and blocks.
- ✅ Accepts an optional parenthesised condition.
- ✅ Requires braces around the `if` body and after `else`.
- ✅ Rejects `else` without a preceding `if` and `while` without a condition.
