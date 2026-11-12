## You can evaluate atoms and bindings; now call procedures

Your evaluator handles atoms, symbols, `quote`, `define`, and `let`. Now any
other list becomes a **procedure call**, and the global environment starts with
the language's first **builtins**: integer arithmetic, comparisons, and list
operations. Everything from the previous stage keeps working.

## Calling a procedure

A list that is not a special form is an application `(operator operand …)`:

1. Evaluate the operator. It is an ordinary expression: `+`, a symbol bound to
   a procedure, or `((car (list * +)) 6 7)`.
2. Evaluate the operands from left to right.
3. If the operator's value is not a procedure, fail with
   `error: not a procedure: <value in written form>`, for example
   `error: not a procedure: "f"`.
4. Check the arity, then the argument types, then compute.

The empty list `()` still evaluates to itself; it is not a call.

## Builtins

| Name                  | Arguments              | Result                                                  |
| --------------------- | ---------------------- | ------------------------------------------------------- |
| `+`                   | any number of integers | the sum; `(+)` is `0`                                   |
| `*`                   | any number of integers | the product; `(*)` is `1`                               |
| `-`                   | at least 1 integer     | `(- a)` is `−a`; otherwise `a` minus each of the others |
| `/`                   | exactly 2 integers     | quotient truncated toward zero                          |
| `remainder`           | exactly 2 integers     | remainder with the sign of the dividend                 |
| `modulo`              | exactly 2 integers     | remainder with the sign of the divisor                  |
| `=` `<` `>` `<=` `>=` | at least 2 integers    | `#t` when every adjacent pair satisfies the relation    |
| `list`                | any number of values   | a new list of the arguments                             |
| `cons`                | a value and a list     | a new list with the value in front                      |
| `car`                 | a non-empty list       | its first element                                       |
| `cdr`                 | a non-empty list       | a new list without the first element                    |
| `null?`               | any value              | `#t` only for the empty list                            |

Builtins are values. They print as `#<builtin:name>`, can be passed around, and
can be bound to other names; error messages always use the builtin's own name.

```lisp
+
(define plus +)
(plus 2 3)
```

```text
#<builtin:+>
5
```

All lists are _proper_ lists: a sequence that ends with `()`. This dialect has
no dotted pairs, so the second argument of `cons` must be a list.

## Exact integers, the same in every language

There are no floating-point numbers. Every integer value, including every
intermediate result, must lie within ±(2^53 − 1), the range in which every track
can represent integers exactly. `+`, `-`, and `*` combine their arguments from
left to right and check **each** intermediate result; leaving the range is an
error, never a silent loss of precision.

Division is where host languages disagree, so the dialect defines it:

$$
\begin{aligned}
(/\ a\ b) &= \operatorname{trunc}(a / b) \\
(\mathrm{remainder}\ a\ b) &= a - b \cdot \operatorname{trunc}(a / b) \\
(\mathrm{modulo}\ a\ b) &= a - b \cdot \lfloor a / b \rfloor
\end{aligned}
$$

```lisp
(/ -7 2)
(remainder -7 2)
(modulo -7 2)
(modulo 7 -2)
```

```text
-3
-1
1
-1
```

[Python's `//` and `%`](ref:integer-division "How the host language rounds integer division and the sign of its remainder") round toward negative infinity, while
JavaScript's `%` truncates. Use them only where they match the definitions
above, and test negative operands. In JavaScript, `Number.isSafeInteger` after
each operation detects an overflow reliably: when the exact result is beyond the
range, the rounded one is too.

## Errors

Arity is checked first; then the arguments, from left to right. Runtime errors
end the program with exit code 1 (stage 4).

| Error                   | Message                                            |
| ----------------------- | -------------------------------------------------- |
| fixed arity             | `car: arity mismatch: expected 1, got 2`           |
| minimum arity           | `<: arity mismatch: expected at least 2, got 1`    |
| wrong type              | `+: expected integer, got "2"`                     |
| empty list for car/cdr  | `car: expected non-empty list, got ()`             |
| non-list for cons       | `cons: expected list, got 2`                       |
| zero divisor            | `/: division by zero` (also `remainder`, `modulo`) |
| out of range            | `*: integer overflow` (also `+`, `-`)              |
| calling a non-procedure | `not a procedure: 5`                               |

The type words are `integer`, `list`, and `non-empty list`. The offending value
is printed in written form, so a string keeps its quotes. Comparisons check that
every argument is an integer before comparing.

```lisp
(+ 1 1)
(/ 1 0)
(+ 2 2)
```

stdout is `2`; stderr starts with `error: /: division by zero`; exit code 1.

## How to approach it

- Represent a builtin as a value with a name, an arity (minimum and optional
  maximum), and a host function. Put them all in the global frame before
  evaluating the program.
- Write the arity check once, for every builtin.
- Keep the list representation simple. Host arrays or lists work; copying in
  `cons` and `cdr` is fine at the sizes the tests use (at most 1,000 elements).
- In Python, `True` is also an `int`: `(+ 1 #t)` must be a type error, so test
  for booleans first.
- In JavaScript, `(a - a % b) / b` computes a truncated quotient without
  rounding problems.
- Check [safe integers](ref:safe-integer "Integers that every track represents exactly") after each step, not only on the final result.

## Try it locally

```sh
printf '(+ 1 (* 2 3))\n(/ -7 2)\n(cons 0 (list 1 2))\n' | python3 main.py
printf '(* 3 3002399751580331)\n' | python3 main.py; echo "exit=$?"
```

The first prints `7`, `-3`, and `(0 1 2)`. The second reports
`error: *: integer overflow` and `exit=1`.

## When a test fails

- **`(/ -7 2)` gave `-4`:** you used floor division.
- **`(modulo -7 2)` gave `-1`:** JavaScript's `%` is a remainder, not a modulo.
- **`9007199254740992` printed instead of an overflow:** check the range after
  each operation.
- **`(car 1 2)` reported a type error:** arity comes before types.
- **The type error shows `2` instead of `"2"`:** print the value in written
  form.
- **`#<builtin:+>` looks different:** builtins print exactly like that, with the
  name they were created with.

## Acceptance criteria

- [ ] Evaluates n-ary `+`, `-`, `*` with identities and negation.
- [ ] Division truncates toward zero for every sign.
- [ ] Remainder takes the dividend's sign, modulo the divisor's.
- [ ] Comparisons chain across several arguments.
- [ ] Builds and takes apart lists with `list`, `cons`, `car`, `cdr`, `null?`.
- [ ] Builtins are values that print as `#<builtin:name>`.
- [ ] Evaluates the operator position like any expression.
- [ ] Keeps results up to 2^53 − 1 exact.
- [ ] Reports integer overflow instead of losing precision.
- [ ] Reports division by zero.
- [ ] A type error names the procedure and shows the bad value.
- [ ] Rejects `car` of the empty list.
- [ ] Rejects `cons` onto a non-list.
- [ ] Checks a fixed arity before argument types.
- [ ] Checks the minimum arity of variadic builtins.
- [ ] Rejects calling a value that is not a procedure.
