## What you have and what comes next

Your parser already reads literals, numbers, strings and nested arrays. One structure is missing: the [object](https://www.rfc-editor.org/rfc/rfc8259#section-4 "RFC 8259, section 4: objects, members and names"). With it you can read any JSON document.

## An object is a sequence with extra rules

It looks like an array, but every **member** has three pieces: a key that is **always** a string, a colon and any value. Members are separated by commas, and the empty object `{}` is valid. `{"x":1}` is valid; `{x:1}` and `{'x':1}` are not.

With objects, your value function covers every possible beginning: `n`, `t`, `f`, `-` or a digit, `"`, `[` and `{`. Any other character already produces `expected a value, found <c>`.

Build the walk in this order:

1. consume `{` and skip whitespace;
2. accept `}` as the empty object;
3. require a string and use it as the key;
4. skip whitespace and require `:`;
5. skip whitespace and read any value;
6. store the pair only once both parts are valid;
7. require a comma or `}`; after a comma, require another key.

Reuse your string parser for keys and your general function for values. Duplicating those rules usually creates differences that are hard to spot.

## Repeated keys

The specification recommends that keys are not repeated, but it neither forbids it nor says what it means. This project sets a concrete rule: **the last value wins**. Keys are compared **after decoding**, so in `{"a":1,"b":2,"a":3}` the third key is also `a`:

```text
input:  {"a": 1, "b": 2, "a": 3}
output: {"a":3,"b":2}
```

Store the members in your language's map or dictionary: `dict` in Python, `map` in Go, `HashMap` in Java or `Map` in TypeScript. In TypeScript prefer `Map` over a plain object: a plain object treats the key `__proto__` specially and reorders keys that look like numbers.

## The canonical form of an object

Every language walks its maps in a different order, and some do not even guarantee one. So that the output does not depend on the map you chose, the printer **sorts the keys**: it writes `{`, the members `"key":value` separated by `,`, and `}`, with no spaces. The idea is the same as in [canonical JSON](https://www.rfc-editor.org/rfc/rfc8785 "RFC 8785: the JSON Canonicalization Scheme (JCS)"), although that standard sorts by UTF-16 units and this project by UTF-8 bytes.

The order is that of each key's **UTF-8 bytes**, compared one by one as unsigned numbers. If one key is a prefix of another, the shorter one goes first. Consequences:

- the empty key `""` comes before all others;
- ASCII uppercase comes before lowercase: `"B"` before `"a"`;
- `"a"` comes before `"ab"`, and `"ab"` before `"b"`;
- non-ASCII characters come after ASCII ones, ordered by their Unicode code.

| Key  | UTF-8 bytes   |
| ---- | ------------- |
| `z`  | `7A`          |
| `é`  | `C3 A9`       |
| `Ａ` | `EF BC A1`    |
| `😀` | `F0 9F 98 80` |

This order matches comparing code points. In Python, `sorted()` on strings already produces it, and so does `sort.Strings` in Go, because Go strings are UTF-8 bytes. In Java and TypeScript it does **not**: `compareTo` and `sort()` compare UTF-16 units, and for them `😀` (D83D DE00) comes before `Ａ` (FF21). There, compare the bytes with [your language's tool](ref:byte-order "Compares or sorts text by its UTF-8 bytes"), for example `Arrays.compareUnsigned` on `getBytes(UTF_8)` in Java or `Buffer.compare` in TypeScript.

## This stage's error messages

| Situation                                     | Message                            | Where it is detected |
| --------------------------------------------- | ---------------------------------- | -------------------- |
| No string follows `{` or a comma              | `expected a string key, found <c>` | at that character    |
| No `:` follows the key                        | `expected ':', found <c>`          | at that character    |
| No value follows `:`                          | `expected a value, found <c>`      | at that character    |
| Neither a comma nor the close follows a value | `expected ',' or '}', found <c>`   | at that character    |

Look at `{"a": 1,}`: after the comma a key is required, so the message is `expected a string key, found '}'`. And in `{"a": 1 "b": 2}` the character found is a double quote: `expected ',' or '}', found '"'`.

## Common mistakes

- Allowing unquoted or single-quoted keys.
- Forgetting the colon or accepting more than one.
- Reusing the array comma logic without requiring a new key.
- Comparing keys before decoding their escapes.
- Sorting with Java's or TypeScript's default comparison.
- Forgetting to escape keys: they use the same canonical form as any string.

## How to test on your computer

Replace `python3 main.py` with your track's `run` command:

```sh
printf '%s' '{"b": 1, "a": 2, "B": 3}' | python3 main.py
printf '%s' '{"😀": 1, "Ａ": 2}' | python3 main.py
printf '%s' '{"a": 1,}' | python3 main.py; echo "exit=$?"
```

The expected outputs are `{"B":3,"a":2,"b":1}`, `{"Ａ":2,"😀":1}`, and the error `expected a string key, found '}'` with `exit=1`. Then run `shipcode test`.

## How to debug it

Try `{}` first, then a single pair, then a nested structure. When an error appears, name what you expected: key, colon, value, comma or close.

- **`byte-order-unicode` fails and everything else passes**: you are sorting by UTF-16 units.
- **`duplicate-keys` shows two `a` keys**: you compare the written text, not the decoded key.
- **`nested-document` fails**: sort in every object, not just at the root.

## Acceptance criteria

- `{}` produces `{}`.
- One member is written without spaces.
- Keys are written sorted.
- Byte order puts the empty key first, then uppercase, and prefixes before longer keys.
- Non-ASCII keys are sorted by UTF-8 bytes, also beyond U+FFFF.
- A repeated key keeps its last value, compared after decoding.
- Keys are sorted at every level of a nested document.
- Keys are written with the same escaping as values.
- Whitespace around keys, colons and values is ignored.
- `{a: 1}` fails with `expected a string key, found 'a'`.
- `{"a" 1}` fails with `expected ':', found '1'`.
- `{"a":}` fails with `expected a value, found '}'`.
- `{"a": 1,}` fails with `expected a string key, found '}'`.
- `{"a": 1 "b": 2}` fails with `expected ',' or '}', found '"'`.
- `{"a": 1` fails with `expected ',' or '}', found end of input`.

In every error stdout stays empty and the exit code is 1. The earlier stages' tests must keep passing.
