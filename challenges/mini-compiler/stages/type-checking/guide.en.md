## Type checking

Every name already points to its declaration. Now you compute the **type** of each expression and reject programs that mix incompatible values, before a single instruction is generated. Mini is [statically typed](https://en.wikipedia.org/wiki/Type_system#Static_type_checking "Types are checked at compile time, not at run time"): once a program passes this phase, the VM will never find an `int` where it expected a `bool`. The new `types` mode prints the type of every declaration.

### The types

- `int` and `bool`.
- Function types `fn(P1, P2, ...) -> R`, or `fn(P1, ...)` when the function returns no value. Two function types are equal when they have the same parameters, in the same order, and the same return.
- A call to a function without a return type produces **no value**. It can only be used as a statement: `log(1);`.

Printed as: `int`, `bool`, `fn(int, int) -> int`, `fn(int)`, `fn()`, `fn(bool) -> fn(int) -> int`.

### Rules

| Construct                | Rule                                                                    | Result               |
| ------------------------ | ----------------------------------------------------------------------- | -------------------- |
| integer · `true`/`false` | —                                                                       | `int` · `bool`       |
| name                     | the type of its declaration; a function has its function type           | that type            |
| `+ - * / %`              | both `int`                                                              | `int`                |
| `< <= > >=`              | both `int`                                                              | `bool`               |
| `== !=`                  | both of the **same** type (int, bool, or function)                      | `bool`               |
| `&& \|\|` · `!`          | `bool`                                                                  | `bool`               |
| unary `-`                | `int`                                                                   | `int`                |
| `f(a1, ...)`             | `f` is a function; same number of arguments; each of its parameter type | `f`'s return type    |
| `let x = e;`             | `e` has a value                                                         | `x` takes `e`'s type |
| `let x: T = e;`          | `e` has type `T`                                                        | `x: T`               |
| `x = e;`                 | `e` has `x`'s type; functions cannot be assigned                        | —                    |
| `if e`, `while e`        | `e` is `bool`                                                           | —                    |
| `print e;`               | `e` has a value (any type)                                              | —                    |
| `return e;` · `return;`  | `e` has the return type · the function has no return type               | —                    |

### Output of the `types` mode

One line per declaration (functions, parameters, and variables), sorted by position:

```text
LINE:COL kind name: TYPE
```

```text
types
fn add(a: int, b: int) -> int {
  return a + b;
}
fn log(n: int) {
  print n;
}
let f = add;
let r = f(1, 2);
let same = f == add;
let l = log;
```

```text
1:4 fn add: fn(int, int) -> int
1:8 param a: int
1:16 param b: int
4:4 fn log: fn(int)
4:8 param n: int
7:5 var f: fn(int, int) -> int
8:5 var r: int
9:5 var same: bool
10:5 var l: fn(int)
```

A variable without an initial value takes its annotation: `let d: int;` prints `var d: int`.

### Errors

Every message is exact. The position also tells stage 9 what to underline.

| Situation                                                            | Message                                          | Position           |
| -------------------------------------------------------------------- | ------------------------------------------------ | ------------------ |
| Binary operator with invalid types                                   | `operator '+' cannot be applied to int and bool` | the operator       |
| Unary operator with an invalid type                                  | `operator '!' cannot be applied to int`          | the operator       |
| Value of another type (let, assignment, condition, argument, return) | `mismatched types: expected bool, found int`     | the expression     |
| Calling something that is not a function                             | `cannot call a value of type int`                | what is called     |
| Number of arguments                                                  | `wrong number of arguments: expected 2, found 1` | what is called     |
| Using the result of a function without return type                   | `expression has no value`                        | the call           |
| `return;` in a function with a return type                           | `missing return value of type int`               | `return`           |
| `return e;` in a function without a return type                      | `function 'log' has no return type`              | the expression `e` |
| Assigning to a function                                              | `cannot assign to function 'f'`                  | the name           |

"The expression" starts at its first token: in `let flag: bool = 1 + 2;` the error is `1:18: error: mismatched types: expected bool, found int` (the `1`). An example with function types:

```text
types
fn add(a: int, b: int) -> int {
  return a + b;
}
let g: fn(int) -> int = add;
```

```text
4:25: error: mismatched types: expected fn(int) -> int, found fn(int, int) -> int
```

"No value" is checked first: if an operand is a call without a return type, the error is `expression has no value` and the operator is not reported. When the number of arguments is wrong, their types are not checked one by one; the call's result is still the declared return type.

### How to implement it

1. Write a `type_of(expr)` function that returns the type and reports errors. You need a special **"no value"** result for calls without a return type and an **"error"** result for expressions that already failed (stage 9 uses it to avoid repeated errors).
2. Write `value(expr)`: it calls `type_of` and, on "no value", reports `expression has no value`. Use it everywhere a value is required; the expression statement is the only place that accepts "no value".
3. Write `expect(expr, T)`: it uses `value` and reports `mismatched types` when the type is not `T`.
4. Track the current function while walking its body so you can check each `return`.
5. Store each declaration's type: the `types` mode prints it, and code generation needs it to decide whether an expression statement leaves a value on the stack.

### Test locally

```sh
printf 'types\nlet a = 1;\nlet b = a < 2;\n' | ./.shipcode/app
```

It must print `1:5 var a: int` and `2:5 var b: bool`.

### When something fails

- **`fn(int)` prints as `fn(int) -> void`**: a function without a return type has no arrow.
- **An argument error points at the call**: `mismatched types` for arguments points at the argument.
- **`==` between functions fails**: equality accepts any pair of the same type, functions included.
- **Two errors for `let x = hello();`**: after `expression has no value` the variable gets the "error" type and nothing else is reported.

### Acceptance criteria

- ✅ Infers `let` types from their initial value and keeps annotations.
- ✅ Lists signatures, parameters, and the types of function values.
- ✅ Types functions that receive and return functions.
- ✅ Rejects binary and unary operators with invalid types.
- ✅ Requires the value to match the annotation, conditions to be `bool`, and every argument to match.
- ✅ Checks the number of arguments and that only functions are called.
- ✅ Rejects using the result of a function without a return type.
- ✅ Checks `return` with a wrong value, `return;` in a function with a return type, and `return e;` in one without.
- ✅ Rejects assigning to a function and mismatched function types.
