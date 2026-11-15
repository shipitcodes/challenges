## What you have and what comes next

You already have a cursor, whitespace handling and the three literals. Now your value function learns a new beginning: if the current character is `-` or a digit from 0 to 9, a number starts. In this stage you validate its shape, keep it **without losing a single digit** and write it in the project's canonical notation.

## The grammar of a number

A JSON number is not “anything your language can convert to a number”. Its [grammar](https://www.rfc-editor.org/rfc/rfc8259#section-6 "RFC 8259, section 6: the grammar of JSON numbers") has pieces in a fixed order:

1. an optional minus sign (there is no leading `+`);
2. a required integer part: `0`, or a digit from 1 to 9 followed by more digits;
3. an optional fraction: a period and at least one digit;
4. an optional exponent: `e` or `E`, an optional `+` or `-` sign, and at least one digit.

```mermaid
---
title: The grammar of a JSON number
---
flowchart LR
  minus["optional -"] --> first{"first digit"}
  first -- "0" --> zero["integer 0"]
  first -- "1 to 9" --> more["more digits"]
  zero --> point{"period?"}
  more --> point
  point -- "yes" --> fraction["one or more digits"]
  point -- "no" --> e{"e or E?"}
  fraction --> e
  e -- "yes" --> sign["optional + or -"]
  sign --> exponent["one or more digits"]
  e -- "no" --> done["end of number"]
  exponent --> done
```

The exact text a number occupies is its **lexeme**. The number ends as soon as the grammar cannot continue; whatever follows belongs to the rest of the parser. For example, in `1.5.2` the number is `1.5` and `.2` is left over.

**Digit** means only the ASCII characters `0` to `9`. Functions such as `isdigit()`, `Character.isDigit` or `unicode.IsDigit` accept digits from other scripts, such as `٣`; do not use them here.

## This stage's error messages

| Situation                                                            | Message                         | Where it is detected            |
| -------------------------------------------------------------------- | ------------------------------- | ------------------------------- |
| A digit is missing after `-`, the period or the exponent             | `expected a digit, found <c>`   | where the digit should be       |
| The integer part starts with `0` and another digit follows, as `012` | `leading zeros are not allowed` | at the number's first character |
| The written exponent is greater than 9999                            | `exponent out of range`         | at the number's first character |

`<c>` follows the previous stage's rule: `end of input`, `U+00XX` for a control character, or the character between single quotes. The “number's first character” is the `-` when there is one. `+1` and `.5` do not even start a number, so they fail with the message you already have: `expected a value, found '+'`.

## A number is an exact decimal

JSON writes numbers in decimal and does not limit how many digits they have. Converting the lexeme to a floating-point number loses information: a `double` cannot hold `12345678901234567890`, and JavaScript would write it as `12345678901234567000`. The specification warns about this [interoperability problem](https://www.rfc-editor.org/rfc/rfc8259#section-6 "A 64-bit double only guarantees about 15 significant digits").

That is why, in this project, your parser keeps every number as an **exact decimal** with three pieces: the sign, the **significant digits** and an exponent. Do not use `float()`, `Number()`, `strconv.ParseFloat` or `Double.parseDouble` to get the value. If you later want to use your parser as a library, you can offer a floating-point conversion to whoever needs it; the canonical output always comes from the exact decimal.

## How the decimal is normalized

While you walk the lexeme, keep the integer digits, the fraction digits and the value of the written exponent. Then:

1. Join the integer and fraction digits. The effective exponent is the written exponent minus the number of fraction digits. So `1.500` is `1500` times `10` to the `-3`.
2. Remove leading zeros. If no digit remains, the number is zero.
3. Remove trailing zeros and add 1 to the exponent for each one. `1500` times `10` to the `-3` becomes `15` times `10` to the `-1`.

The result is the significant digits $d_1 d_2 \ldots d_k$ (there are $k$ of them) and the **point position** $p$, which is $k$ plus the final exponent. With them, the value is:

$$
\pm\, 0.d_1 d_2 \ldots d_k \times 10^{p}
$$

For example, `1.5` has digits `15`, $k = 2$ and $p = 1$; `1000` has digits `1`, $k = 1$ and $p = 4$; `0.01` has digits `1` and $p = -1$.

## The canonical notation

Zero is always written `0`, without a sign, even when the input is `-0.0`. A negative non-zero number starts with `-`. For everything else, choose the first row that applies:

| Case              | Condition        | Form                                                                                                   | Examples                        |
| ----------------- | ---------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------- |
| Integer           | $k \le p \le 21$ | the digits followed by $p - k$ zeros                                                                   | `1000`, `100000000000000000000` |
| With integer part | $0 < p \le 21$   | the first $p$ digits, a period and the rest                                                            | `1.5`, `2.5`                    |
| Less than 1       | $-6 < p \le 0$   | `0.`, then $-p$ zeros and the digits                                                                   | `0.01`, `0.000001`              |
| Exponent notation | any other case   | the first digit, a period and the rest if $k > 1$, then `e`, the sign `+` or `-`, and $p - 1$ unsigned | `1e+21`, `6.02e+23`, `1e-7`     |

If you know JavaScript, this is the same notation as [Number::toString](https://tc39.es/ecma262/#sec-numeric-types-number-tostring "ECMA-262: the algorithm JavaScript uses to write a number"), but applied to your exact digits instead of a `double`. In exponent notation the sign always appears: `1e+21`, never `1e21`.

| Input                                  | Digits | $p$ | Output                                 |
| -------------------------------------- | ------ | --- | -------------------------------------- |
| `1.500`                                | `15`   | 1   | `1.5`                                  |
| `1E3`                                  | `1`    | 4   | `1000`                                 |
| `25e-1`                                | `25`   | 1   | `2.5`                                  |
| `0.0000001`                            | `1`    | -6  | `1e-7`                                 |
| `6.02e23`                              | `602`  | 24  | `6.02e+23`                             |
| `1000000000000000000000`               | `1`    | 22  | `1e+21`                                |
| `0.1000000000000000055511151231257827` | (34)   | 0   | `0.1000000000000000055511151231257827` |

## The exponent limit

So that the exponent fits in a normal integer in every language, the project sets a limit: the **written exponent**, not counting its leading zeros, may be at most 9999. `-2E-09999` is valid and is written `-2e-9999`; `1e10000` fails with `exponent out of range`. Check how many digits remain after removing the leading zeros **before** converting them to an integer with [your language's conversion](ref:int-conversion "Converts a string of digits you already validated into an integer"); that way it can never overflow.

## Build one piece at a time

1. In your value function, send `-` and digits to a new number function.
2. Accept `0` and unsigned integers; then add the minus sign.
3. Add the leading-zero error.
4. Add the fraction and then the exponent, each with its missing-digit error.
5. Store the pieces in your own number structure and normalize them.
6. Write the part of `canonical` that prints numbers, row by row from the table.

After each step, try one input that should pass and one that should fail.

## Common mistakes

- Converting to floating point and losing digits, or producing `1000.0`, a badly written `1e+21`, or `-0`.
- Skipping whitespace inside the number and accepting `1 2` as one number.
- Accepting `01` because your language converts it without complaint.
- Forgetting that the exponent may have leading zeros: `1e0005` equals `1e5`.
- Writing `1e21` or `6.02e23` without the exponent's `+` sign.

## How to test on your computer

Replace `python3 main.py` with your track's `run` command:

```sh
printf '1.500' | python3 main.py
printf '0.0000001' | python3 main.py
printf '12345678901234567890' | python3 main.py
printf '012' | python3 main.py; echo "exit=$?"
```

The expected outputs are `1.5`, `1e-7`, `12345678901234567890`, and the error `leading zeros are not allowed` with `exit=1`. Then run `shipcode test`.

## How to debug it

- **A number has one digit too many or too few at the end**: check when you remove zeros and how you adjust the exponent.
- **The boundary cases fail** (`small-plain`, `small-exponent`, `large-plain`, `large-exponent`): print $k$ and $p$ to stderr and compare with the table; it is almost always a `<` that should be `<=`.
- **`exact-integer` or `exact-fraction` fail**: somewhere you convert to floating point.
- **`non-ascii-digit` fails**: your digit check accepts characters that are not ASCII.

## Acceptance criteria

- `0` produces `0`.
- `-42` produces `-42`.
- `-0.0` produces `0`.
- `1.500` produces `1.5`.
- `1E3` produces `1000`.
- `25e-1` produces `2.5`.
- `0.000001` produces `0.000001`.
- `0.0000001` produces `1e-7`.
- `100000000000000000000` (21 digits) stays the same.
- `1000000000000000000000` (22 digits) produces `1e+21`.
- `6.02e23` produces `6.02e+23`.
- `12345678901234567890` stays the same.
- `0.1000000000000000055511151231257827` stays the same.
- `-2E-09999` produces `-2e-9999`.
- `1e10000` fails with `exponent out of range`.
- `012` fails with `leading zeros are not allowed`.
- `-` fails with `expected a digit, found end of input`.
- `1.e5` fails with `expected a digit, found 'e'`.
- `+1` fails with `expected a value, found '+'`.
- `-٣` fails with `expected a digit, found '٣'`.

In every error stdout stays empty and the exit code is 1. The previous stage's tests must keep passing.
