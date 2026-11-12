## Declarations, assignments, and blocks

Your parser already understands expressions, `print`, and expression statements. Now you add the statements that manage state: declaring variables with `let`, reassigning them, and grouping them into `{ ... }` blocks. The first **types** also appear in the syntax: `int` and `bool`.

### The new forms

```text
let a = 1;          // initial value, the type is inferred later
let b: int = 2;     // type and initial value
let c: bool;        // type only: assigned later
c = b > a;          // assignment
{                   // block: opens a new scope
  let d = 3;
  print d;
}
```

Exact rules:

- After a `let` name comes `:` or `=`. With `:` a type follows and, optionally, `= value`. `let x;` is a syntax error.
- A type is `int` or `bool` (function types arrive in stage 5). An identifier such as `string` is not a type.
- A statement that starts with an **identifier immediately followed by `=`** is an assignment. That is how `x = 1;` differs from `x == 1;`, which is an expression. `(x) = 1;` is not an assignment: after the expression `(x)` a `;` is expected.
- A block holds zero or more statements and ends with `}`. A block may appear as a statement anywhere, including the top level.

### How they print

Simple statements take one line. A block prints as `(block`, and each inner statement goes on its own line with **two more spaces** of indentation; the `)` that closes the block is appended **to the end of the last line**, Lisp style. An empty block is `(block)`.

| Statement         | Printed form         |
| ----------------- | -------------------- |
| `let a = 1;`      | `(let a _ 1)`        |
| `let b: int = 2;` | `(let b int 2)`      |
| `let c: bool;`    | `(let c bool _)`     |
| `x = x + 1;`      | `(assign x (+ x 1))` |
| `{ }`             | `(block)`            |

The `_` marks a missing part: no type or no initial value.

```text
ast
{
  let a = 1;
  {
    print a;
  }
  {}
}
print 2;
```

```text
(block
  (let a _ 1)
  (block
    (print a))
  (block))
(print 2)
```

Notice how `(print a))` closes both the `print` and the inner block, and `(block))` closes the empty block and the outer one.

### New errors

| Input                | Diagnostic                                             |
| -------------------- | ------------------------------------------------------ |
| `let x;`             | `1:6: error: expected ':' or '=', found ';'`           |
| `let = 5;`           | `1:5: error: expected identifier, found '='`           |
| `let if = 1;`        | `1:5: error: expected identifier, found 'if'`          |
| `let s: string = 1;` | `1:8: error: expected type, found identifier 'string'` |
| `(x) = 1;`           | `1:5: error: expected ';', found '='`                  |
| `print 1;` then `}`  | `2:1: error: expected expression, found '}'`           |

An unclosed block is detected at the end: with `{` on line 1, `print 1;` on line 2, and a final newline, the error is `3:1: error: expected '}', found end of input`. A block's loop must stop at `}` **or** at `eof`; otherwise you would try to parse a statement at the end of input.

### How to implement it

1. Write a `statement()` function that decides on the first token: `let`, `print`, `{`, or, if it is an identifier and the **next** token is `=`, an assignment. Everything else is an expression followed by `;`.
2. Write `type()` separately: stage 5 extends it with function types.
3. To print with indentation, build a list of lines. Each statement appends its lines with its level's prefix; when a block ends, append `)` to the last line in the list.

### Test locally

```sh
printf 'ast\nlet b: int = 2;\n{ b = b + 1; }\n' | ./.shipcode/app
```

It must print `(let b int 2)`, then `(block` and `  (assign b (+ b 1)))`.

### When something fails

- **`x == 1;` parses as an assignment**: compare the next token with the `=` symbol, not with a text prefix.
- **Closing parentheses on their own line**: the `)` is appended to the last existing line.
- **`let x;` says `expected '='`**: the message must name both options: `expected ':' or '='`.

### Acceptance criteria

- ✅ Prints the three `let` forms with `_` for missing parts.
- ✅ Tells the assignment `x = ...` apart from the expression `x == ...`.
- ✅ Indents nested blocks and closes parentheses on the last line.
- ✅ Rejects `let` without a type or a value, without a name, or with a keyword as its name.
- ✅ Rejects a type that is not `int`, `bool`, or `fn`.
- ✅ Reports a missing `}` at end of input.
- ✅ Only a bare name followed by `=` is an assignment.
- ✅ Rejects a `}` with no open block.
