## Functions in the tree

Your parser already recognises the whole main program. Now complete the grammar with **functions**: declarations with typed parameters, return types, `return`, calls, and **function types**. When this stage is done your parser accepts any Mini program.

### Declarations

```text
fn add(a: int, b: int) -> int {
  return a + b;
}
fn hello() {          // no "->": the function returns no value
  print 1;
  return;             // return without a value
}
```

- Functions are declared only at the **top level**. Inside a block, `fn` starts no statement and produces `expected expression, found 'fn'`.
- Each parameter is `name: type`. A trailing comma is not allowed.
- `-> type` is optional. The body is a mandatory block.
- `return expr;` and `return;` are statements. This stage only parses them; stage 6 rejects `return` outside a function and stage 7 checks the value.

### Function types

A function type describes parameters and return: `fn(int, bool) -> int`, `fn()` (no parameters, no return), `fn(int) -> fn(int) -> int` (returns another function: the arrow associates to the right). They are used in parameters, return types, and `let`.

### Calls

A call is a **postfix** operator: any primary expression followed by `( arguments )`, and it can be chained: `g(x)(y)` calls the result of `g(x)`. It binds tighter than any unary operator: `-f(1)` is `-(f(1))`.

### How they print

| Construct                         | Form                                         |
| --------------------------------- | -------------------------------------------- |
| `fn add(a: int, b: int) -> int B` | `(fn add ((a int) (b int)) int` / body / `)` |
| no return type, no parameters     | `(fn hello () _` / body / `)`                |
| `return e;` · `return;`           | `(return e)` · `(return)`                    |
| `f(1, x)` · `f()`                 | `(call f 1 x)` · `(call f)`                  |
| `g(x)(y)`                         | `(call (call g x) y)`                        |
| type `fn(int, bool) -> int`       | `(fn (int bool) int)`                        |
| type `fn(int)`                    | `(fn (int) _)`                               |

```text
ast
fn apply(f: fn(int) -> int, x: int) -> int {
  return f(x);
}
fn make() -> fn() -> int {
  return zero;
}
let g: fn(int, bool) = h;
```

```text
(fn apply ((f (fn (int) int)) (x int)) int
  (block
    (return (call f x))))
(fn make () (fn () int)
  (block
    (return zero)))
(let g (fn (int bool) _) h)
```

The function body prints like any block, two spaces to the right. Functions and top-level statements appear in source order.

### New errors

| Input               | Diagnostic                                          |
| ------------------- | --------------------------------------------------- |
| `fn f(a) {}`        | `1:7: error: expected ':', found ')'`               |
| `print f(1, );`     | `1:12: error: expected expression, found ')'`       |
| `print f(1 2);`     | `1:11: error: expected ')', found integer 2`        |
| `fn f() -> int;`    | `1:14: error: expected '{', found ';'`              |
| `let f: fn int;`    | `1:11: error: expected '(', found 'int'`            |
| `fn` inside a block | `expected expression, found 'fn'` at the inner `fn` |

After each argument or parameter, a `,` continues the list; anything else must be `)`. That is why `f(1 2)` says `expected ')'`. The same holds for parameter lists and for type lists inside `fn(...)`. Other possible expectations: `expected identifier` (function or parameter name), `expected '('` after the name, and `expected type`.

### How to implement it

1. The top level decides with one token: `fn` leads to a declaration; anything else is a statement. `statement()` must not accept `fn`.
2. Extend `type()` with the case `fn ( types ) [-> type]`. Since `type()` calls itself for the return type, `fn() -> fn() -> int` comes for free.
3. In the unary level, after parsing a primary, loop while the current token is `(`: parse the arguments and wrap the expression in a call node. Keep the `(` token: the VM uses it to know each call's line.
4. A call's span runs from the start of the callee to the final `)`.

### Test locally

```sh
printf 'ast\nprint -f(1) + g(2)(3) * 2;\n' | ./.shipcode/app
```

It must print `(print (+ (- (call f 1)) (* (call (call g 2) 3) 2)))`.

### When something fails

- **`-f(1)` comes out as `(call (- f) 1)`**: the call loop belongs in the primary level, before the unary operator applies.
- **The return type goes missing**: print `_` when there is no `->`, both in functions and in function types.
- **`fn` inside a block is accepted**: only the top-level loop may recognise `fn`.

### Acceptance criteria

- ✅ Prints a function with typed parameters and a return type.
- ✅ Uses `_` when there is no return type and prints a bare `return`.
- ✅ Parses calls with arguments, without arguments, and chained.
- ✅ Parses function types in parameters, return types, and `let`.
- ✅ A call binds tighter than unary minus.
- ✅ Combines functions, control flow, and top-level code.
- ✅ Requires a type on every parameter and rejects a trailing comma.
- ✅ Reports `expected ')'` between arguments without a separator.
- ✅ Rejects nested functions, functions without a body, and function types without parentheses.
