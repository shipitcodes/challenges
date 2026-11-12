## Useful diagnostics

Your compiler already rejects invalid programs, but it stops at the first problem and only gives a position. A good compiler shows **every** semantic error at once, in order, points at the line with an underline, and avoids **cascading errors**: one root cause must not produce ten messages. This stage adds no mode; it changes what stderr looks like in all of them.

### The full format

Each diagnostic takes three lines, and a summary goes at the end:

```text
LINE:COL: error: MESSAGE
    SOURCE LINE
    ^^^^
N errors
```

- The first line is the same as in earlier stages, so earlier tests keep passing.
- The second: four spaces and the source line **exactly as written**. If it ends with `\r`, drop it. If the position is past the last line (an error at end of input), the line is empty and only the four spaces are printed.
- The third: four spaces, `COL - 1` spaces, and as many `^` as the span is long. If the span continues on another line, underline to the end of the starting line. It is at least one `^`.
- The summary is `1 error` or `N errors`.

```text
check
let a = 1;
let ok: bool = a * (a + 2);
```

```text
2:16: error: mismatched types: expected bool, found int
    let ok: bool = a * (a + 2);
                   ^^^^^^^^^^^
1 error
```

### What each span covers

| Diagnostic                                                          | Underlined span                            |
| ------------------------------------------------------------------- | ------------------------------------------ |
| Lexical errors                                                      | the character or the literal               |
| Syntax errors                                                       | the token found (`end of input` is 1 wide) |
| `undefined name`, `already declared`, `cannot assign to function`   | the name                                   |
| `return outside of a function`, `missing return value`              | the `return` keyword                       |
| `operator ... cannot be applied`                                    | the operator                               |
| `mismatched types`, `expression has no value`, `has no return type` | the whole expression                       |
| `cannot call`, `wrong number of arguments`                          | the expression being called                |
| `use of possibly uninitialized variable`                            | the use                                    |
| `missing return in function`                                        | the function name                          |
| `unreachable code`                                                  | the statement's first token                |

An expression runs from the start of its first token to the end of its last one, and a parenthesised expression includes its parentheses. That is why you kept spans since stage 2.

### Every error, in order

- A **lexical or syntax error** stops everything: only that one is reported (with context and `1 error`).
- If the program parses, **every** semantic phase (names, types, and flow) runs even when there are errors, and all of them are reported together.
- They are sorted by line, then by column. If two share a position, the name error comes first, then the type error, then the flow error; within a phase, in the order they were found.

```text
check
fn f() -> int {
  let x: int;
  print x;
  return true;
}
let y = 1 + false;
print z;
```

```text
3:9: error: use of possibly uninitialized variable 'x'
      print x;
            ^
4:10: error: mismatched types: expected int, found bool
      return true;
             ^^^^
6:11: error: operator '+' cannot be applied to int and bool
    let y = 1 + false;
              ^
7:7: error: undefined name 'z'
    print z;
          ^
4 errors
```

The flow error on line 3 is found last but printed first.

### No cascading errors

The technique is a special **error** type: once an expression has produced a diagnostic, its type is _error_, and every rule that receives it as an operand or a value **stays silent**.

- An undefined name has type _error_.
- An operator, a comparison, a `mismatched types` check, or a condition with an _error_ operand reports nothing, and its result is _error_ too.
- A variable declared with an _error_ value has type _error_; its later uses report nothing.
- A call to something of type _error_ does not report the call, but **does check** its arguments.
- Flow analysis ignores undefined names.

```text
check
let a = missing + 1;
print a + true;
print a * 2;
```

```text
1:9: error: undefined name 'missing'
    let a = missing + 1;
            ^^^^^^^
1 error
```

By contrast, `print nope(1, true + 1);` gives two errors: `undefined name 'nope'` at 1:7 and the argument's `+` operator at 1:20.

### How to implement it

1. Collect diagnostics in a list instead of stopping at the first one. Each keeps its span, message, phase, and a sequence number.
2. Run names, types, and flow whenever parsing succeeds. Afterwards, if the list is not empty, sort it, print it, and exit with 65.
3. For the context, split the original source on `\n` and take the line where the span starts.
4. Review every type rule: if any input type is _error_, return _error_ without reporting.

### Test locally

```sh
printf 'check\nprint first + second;\n' | ./.shipcode/app
```

It must report both undefined names with their underlines and end with `2 errors`.

### When something fails

- **Underlines are shifted**: count columns in bytes and do not alter the spaces of the original line.
- **A type error is missing when there are name errors**: do not stop after resolving names.
- **`operator '+' cannot be applied to error and bool` appears**: that case must stay silent.
- **The summary says `1 errors`**: the singular is `1 error`.

### Acceptance criteria

- ✅ Prints the source line and an underline below the error, and ends with the summary.
- ✅ Underlines the whole offending expression.
- ✅ Reports every semantic error sorted by position, mixing flow and type errors.
- ✅ Errors on the same line are sorted by column.
- ✅ An unknown type does not produce cascading errors.
- ✅ Arguments of an unknown function are still checked.
- ✅ A syntax error stops at the first diagnostic.
- ✅ An end-of-input error shows an empty source line.
- ✅ Lexical errors also show context.
- ✅ A span that crosses lines is underlined to the end of its first line.
- ✅ Ends with the correct number of errors.
