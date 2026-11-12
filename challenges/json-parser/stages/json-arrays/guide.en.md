## What you have and what comes next

You can already read every simple value: literals, exact numbers and strings. Now comes the first structure that contains other values: the [array](https://www.rfc-editor.org/rfc/rfc8259#section-5 "RFC 8259, section 5: arrays"). After `[` there may come `]` or a sequence of values separated by commas.

## Recursion appears here

An array does not need a different function for each kind of element. It calls the same operation that already reads “one JSON value”, and that function decides whether the next element is a literal, a number, a string or **another array**. This is called **recursive descent**: the structure of your functions follows the structure of the grammar.

```mermaid
---
title: Walking through an array
---
flowchart LR
  open["consume the opening bracket"] --> empty{"does a closing bracket follow?"}
  empty -- "yes" --> done["empty array"]
  empty -- "no" --> value["require a value"]
  value --> separator{"comma or close?"}
  separator -- "comma" --> value
  separator -- "close" --> complete["complete array"]
  separator -- "other" --> error["error"]
```

Notice the word “require”. After a comma you cannot accept the closing bracket right away; that is why `[1,]` fails naturally. Think in two states: “expecting a value” and “expecting a comma or the close”.

## Whitespace and separators

Whitespace may appear between tokens: after `[`, around every value, next to a comma and before `]`. It never appears inside a number or a literal. Use your skip-whitespace operation at those boundaries and nowhere else.

Do not split the text on commas: a comma can be inside a string, as in `["a,b"]`, or inside a nested array.

## The canonical form of an array

The printer writes `[`, the elements **in their original order** separated by `,`, and `]`, with no spaces. Each element uses its own canonical form. Arrays are not sorted and keep repeated elements:

```text
input:  [ null , true,false , -1.50 , "x" ]
output: [null,true,false,-1.5,"x"]
```

## This stage's error messages

| Situation                                        | Message                          | Where it is detected |
| ------------------------------------------------ | -------------------------------- | -------------------- |
| No value follows `[` or a comma                  | `expected a value, found <c>`    | at that character    |
| Neither a comma nor the close follows an element | `expected ',' or ']', found <c>` | at that character    |

`<c>` can be `end of input`, for example in `[1, 2`. A leftover closing bracket at the end of the document is already covered by the first stage's rule: `[1]]` fails with `expected end of input, found ']'`.

## Depth

Every nested array adds a pending recursive call. In the last stage you will limit the depth so that hostile input with thousands of `[` cannot bring your program down. For now it is enough for recursion to work for a few levels.

## Build one piece at a time

1. Send `[` from your value function to a new array function.
2. Handle the empty array first: it avoids many conditionals.
3. Read an element with your general value function and store it only once it was read successfully.
4. Require a comma or the close; after a comma, require another value.
5. Write the part of `canonical` that prints arrays by calling itself for each element.

## Common mistakes

- Accepting a trailing comma or a leading comma.
- Forgetting the empty array.
- Skipping whitespace inside the number function and accepting `[1 2]` as one number.
- Sorting or deduplicating: arrays keep their order.

## How to test on your computer

Replace `python3 main.py` with your track's `run` command:

```sh
printf '%s' '[ [], [1, [2, [3]]], [[]] ]' | python3 main.py
printf '%s' '["a,b", "]"]' | python3 main.py
printf '%s' '[1 2]' | python3 main.py; echo "exit=$?"
```

The expected outputs are `[[],[1,[2,[3]]],[[]]]`, `["a,b","]"]`, and the error `expected ',' or ']', found '2'` with `exit=1`. Then run `shipcode test`.

## How to debug it

Draw the tree of `[1,[true,null]]`: a root array with two elements; the second one is another array with two elements. If something fails, write the depth, the cursor and the expected state to stderr whenever you enter and leave your array function.

- **`trailing-comma` passes as valid**: after the comma you accept the close.
- **`delimiters-inside-strings` fails**: you are searching the text for commas or brackets instead of using the string parser.
- **`multiline-whitespace` fails**: you are not skipping whitespace at some boundary.

## Acceptance criteria

- `[]` produces `[]`.
- An array with every earlier value is written without spaces and with canonical numbers.
- Arrays nested several levels deep are preserved.
- Whitespace and line breaks between tokens are ignored.
- Order and repeated elements are preserved.
- Commas and brackets inside strings are not mistaken for separators.
- `[1,]` fails with `expected a value, found ']'`.
- `[,1]` fails with `expected a value, found ','`.
- `[1 2]` fails with `expected ',' or ']', found '2'`.
- `[1, 2` fails with `expected ',' or ']', found end of input`.
- `[1}` fails with `expected ',' or ']', found '}'`.
- `[1]]` fails with `expected end of input, found ']'`.

In every error stdout stays empty and the exit code is 1. The earlier stages' tests must keep passing.
