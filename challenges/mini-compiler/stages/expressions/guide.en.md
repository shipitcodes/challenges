## Expressions with precedence

You already have a lexer that produces tokens with positions. Now you build the first part of the **parser**: it turns those tokens into an [abstract syntax tree](https://en.wikipedia.org/wiki/Abstract_syntax_tree "A tree that represents program structure without details such as parentheses or semicolons") (AST) and prints it in the `ast` mode. At this stage a program contains only two kinds of statement: `print expr;` and `expr;`.

### Mental model: precedence levels

`1 + 2 * 3` is 7 because `*` groups before `+`. The parser follows that rule with one level per group of operators. From lowest to highest precedence:

| Level | Operators            | Associativity |
| ----- | -------------------- | ------------- |
| 1     | `\|\|`               | left          |
| 2     | `&&`                 | left          |
| 3     | `==` `!=`            | left          |
| 4     | `<` `<=` `>` `>=`    | left          |
| 5     | `+` `-`              | left          |
| 6     | `*` `/` `%`          | left          |
| 7     | unary `-` `!`        | right         |
| 8     | literal, name, `( )` | —             |

Each level parses operands from the next level and, while it sees one of its own operators, keeps combining to the left: `10 - 4 - 3` is `(10 - 4) - 3`. Unary operators apply right to left: `- -x` is `-(-x)`. Chained comparisons are valid syntax: `a < b < c` groups as `(a < b) < c` (the type stage rejects it later). This technique is [precedence-based recursive descent](https://www.engr.mun.ca/~theo/Misc/exp_parsing.htm "Expression parsing with one function or loop per precedence level"); a [Pratt parser](https://journal.stuffwithstuff.com/2011/03/19/pratt-parsers-expression-parsing-made-easy/ "A variant that attaches a function and a precedence to each token") builds the same tree.

### Output of the `ast` mode

Each top-level statement takes one line. Expressions are printed as [S-expressions](https://en.wikipedia.org/wiki/S-expression "Parenthesised list notation: operator first, then operands"):

| Construct     | Printed form                                               |
| ------------- | ---------------------------------------------------------- |
| integer       | its decimal value: `007` prints as `7`                     |
| boolean       | `true`, `false`                                            |
| name          | the name: `total`                                          |
| binary        | `(OP left right)`: `(+ a 1)`                               |
| unary         | `(OP operand)`: `(- x)`, `(! ready)`                       |
| `( expr )`    | the inner expression: parentheses do not exist in the tree |
| `print expr;` | `(print EXPR)`                                             |
| `expr;`       | `(expr EXPR)`                                              |

Atoms are separated by one space, with no space after `(` or before `)`. A program without statements (for example, only comments) prints nothing.

```text
ast
print (1 + 2) * -x;
done || ready && 3 < n;
```

```text
(print (* (+ 1 2) (- x)))
(expr (|| done (&& ready (< 3 n))))
```

### Syntax errors

The parser stops at the **first** error (there is no recovery). The message always has the form `expected WHAT, found TOKEN`, and the position is the start of the token that was found. The token is described like this:

| Token      | Description         |
| ---------- | ------------------- |
| symbol     | `';'`, `'*'`        |
| keyword    | `'print'`, `'else'` |
| identifier | `identifier 'foo'`  |
| integer    | `integer 42`        |
| end        | `end of input`      |

Three expectations appear at this stage:

- Where an operand must start: `expected expression`.
- After `( expr`: `expected ')'`.
- After a statement's expression: `expected ';'`.

```text
ast
print 1 + 2
print 3;
```

```text
2:1: error: expected ';', found 'print'
```

`print 1 + ;` gives `1:11: error: expected expression, found ';'`, `print (1 + 2;` gives `1:13: error: expected ')', found ';'`, and `* 3;` gives `1:1: error: expected expression, found '*'`. Lexical errors still apply: in `ast` mode, `print 1 # 2;` reports `1:9: error: unexpected character '#'`.

### How to implement it

1. Lex everything before parsing. The parser walks the token list with an index and two operations: _peek_ at the current token and _consume_ it.
2. Write an `expect(symbol)` function that consumes the token or raises `expected 'symbol', found ...`. You will reuse it in every stage.
3. A binary level looks like this (pseudocode):

   ```text
   sum_level():
     left = product_level()
     while the current token is + or -:
       op = consume()
       right = product_level()
       left = Binary(op, left, right)
     return left
   ```

4. Store each node's **span**: from the start of its first token to the end of its last one; a parenthesised expression includes the parentheses. It is not printed today, but stage 9 uses it to underline whole expressions.
5. To print, walk the tree recursively and concatenate strings.

### Test locally

```sh
printf 'ast\nprint 1 + 2 * 3;\n' | ./.shipcode/app      # Rust and C++
printf 'ast\nprint 1 + 2 * 3;\n' | node src/index.ts    # TypeScript
```

It must print `(print (+ 1 (* 2 3)))` and exit with 0.

### When something fails

- **`10 - 4 - 3` comes out as `(- 10 (- 4 3))`**: you used right recursion in a binary level; use a loop.
- **Extra parentheses appear**: do not create a node for `( expr )`; return the inner expression.
- **`-x * y` comes out as `(- (* x y))`**: the unary operator must take only its immediate operand.
- **The error points at the previous token**: the position is the token that was found, not the last one consumed.

### Acceptance criteria

- ✅ Groups `*` before `+`.
- ✅ Associates `-` and `/` to the left.
- ✅ Parentheses change grouping and do not appear in the tree.
- ✅ Nests unary `-` and `!` and binds them tighter than `*`.
- ✅ Puts comparison below arithmetic and equality below comparison.
- ✅ Gives `&&` higher precedence than `||`.
- ✅ Applies all six binary levels in one expression.
- ✅ Prints expression statements as `(expr ...)`.
- ✅ An empty program prints nothing.
- ✅ Reports a missing operand, a missing `)`, and a missing `;`.
- ✅ Rejects a statement that starts with a binary operator.
- ✅ Lexical errors also stop the `ast` mode.
