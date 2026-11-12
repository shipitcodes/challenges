## Symbol table and scopes

Your parser produces the complete tree of any Mini program. The second phase starts here: **understanding** the program. The first step is [name resolution](https://en.wikipedia.org/wiki/Name_resolution_%28programming_languages%29 "Deciding which declaration each occurrence of a name refers to"): for every use of a name, find the declaration it refers to. The new `symbols` mode prints that relation.

### Mental model: a stack of scopes

A **scope** is a map from names to declarations. Mini has three levels:

```mermaid
---
title: Mini's scope chain
---
flowchart TB
  global["Global: every function (hoisted)"]
  main["Main program: top-level let"]
  f["Function: parameters and body let"]
  b1["Nested { } block"]
  b2["Nested { } block"]
  global --> main
  global --> f
  main --> b1
  f --> b2
```

- **Global**: every function in the program. They are registered **before** resolving anything else, so a function is visible even before its declaration (functions are _hoisted_). That allows mutual recursion.
- **Main program**: variables declared with `let` at the top level.
- **Function**: its parameters **and** the top-level declarations of its body share a single scope. Its parent is the global scope, not the main program: a function **does not see** the main program's variables.
- Every nested `{ }` block, including the bodies of `if`, `else`, and `while`, opens a child scope that closes at its `}`.

To resolve a name, search from the innermost scope outward; the first scope that contains it wins. An inner name **shadows** the outer one only while its scope is open.

### Exact rules

- A variable is visible **after** its `let` statement. That is why, in `let x = x + 1;` inside a block, the `x` in the initial value is the outer one.
- A name is declared once per scope. A second declaration in the same scope is an error, even with a different type. Repeated functions too.
- Uses are: names inside expressions (including the called name, such as `f` in `f(1)`) and the target of an assignment. Declarations are not uses.
- `return` at the top level is an error: it only exists inside functions.

### Output of the `symbols` mode

One line per use, sorted by the use's position:

```text
LINE:COL name -> LINE:COL kind
```

The second position is that of the **name** in its declaration, and `kind` is `fn`, `param`, or `var`.

```text
symbols
let x = 1;
{
  let x = x + 1;
  print x;
}
```

```text
3:11 x -> 1:5 var
4:9 x -> 3:7 var
```

With hoisted functions:

```text
symbols
print isEven(4);
fn isEven(n: int) -> bool {
  if n == 0 { return true; }
  return isOdd(n - 1);
}
fn isOdd(n: int) -> bool {
  if n == 0 { return false; }
  return isEven(n - 1);
}
```

```text
1:7 isEven -> 2:4 fn
3:6 n -> 2:11 param
4:10 isOdd -> 6:4 fn
4:16 n -> 2:11 param
7:6 n -> 6:10 param
8:10 isEven -> 2:4 fn
8:17 n -> 6:10 param
```

A program without uses prints nothing.

### Errors

| Situation                            | Message                                 | Position             |
| ------------------------------------ | --------------------------------------- | -------------------- |
| Name with no visible declaration     | `undefined name 'b'`                    | the use              |
| Second declaration in the same scope | `'a' is already declared in this scope` | the repeated name    |
| `return` at the top level            | `return outside of a function`          | the `return` keyword |

```text
symbols
let limit = 10;
fn over(n: int) -> bool {
  return n > limit;
}
```

```text
3:14: error: undefined name 'limit'
```

Mini has no closures: capturing variables requires storing them off the stack (_upvalues_), which is outside this project. Other cases: `print n; let n = 1;` reports `1:7: error: undefined name 'n'`; a parameter redeclared with `let` in its function body reports `already declared`; by contrast, a local variable may shadow a function name because the function scope is a child of the global one.

### How to implement it

1. Walk the tree with a **stack of maps**. Entering a block pushes an empty map; leaving it pops it.
2. First pass: register every function in the global map.
3. For the main program the stack starts as `[global, main]`. For each function, as `[global, function]`, with the parameters already declared.
4. In a `let`, resolve the initial value first and declare the name **afterwards**.
5. Annotate each name node with the declaration you found (or "unresolved"). The type, flow, and bytecode stages use that annotation, so never look names up by text again later.
6. Collect the uses in a list and sort them by position before printing.

### Test locally

```sh
printf 'symbols\nlet a = 1;\nprint a;\n' | ./.shipcode/app
```

It must print `2:7 a -> 1:5 var`.

### When something fails

- **The initial value points to the new variable**: declare after resolving the value.
- **A function sees main-program variables**: the parent of a function scope is the global scope.
- **A parameter and a body `let` coexist**: the body does not open a new scope; it uses the function's.
- **Lines come out unsorted**: sort by line, then by column of the use.

### Acceptance criteria

- ✅ Lists every use, including assignment targets.
- ✅ Inner declarations shadow outer ones only inside their block.
- ✅ An initial value still sees the outer variable.
- ✅ Functions are visible before their declaration.
- ✅ Parameters and locals resolve inside their function; a local may shadow a function name.
- ✅ Reports names that are undefined, used before their declaration, or used outside their block.
- ✅ Functions do not capture top-level variables.
- ✅ Rejects duplicate declarations: variables, parameters, a parameter and a body local, and functions.
- ✅ Rejects `return` at the top level.
