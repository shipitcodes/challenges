## Your compiler, end to end

In this project you build a complete compiler for **Mini**, a small statically typed language, plus the virtual machine that runs its bytecode. Everything lives in **one program** that reads standard input and writes its result to standard output. Each stage adds one compiler phase, and each phase has its own output mode, so the tests can observe exactly the layer you are building.

This first guide is also the **language reference**: the complete grammar, the modes, the exit codes, and the integer rules are all here. Later stages detail each part when you need it. Come back to this page whenever you want the big picture.

### The program contract

Your program reads **all** of standard input. The first line, without its newline, is the **mode**. Everything after the first `\n` is the Mini **source code**. Source line 1 is the line right after the mode.

```text
tokens            ← mode line
let x = 1;        ← source line 1
print x;          ← line 2
```

| Mode                    | Introduced in      | What it prints on stdout                       |
| ----------------------- | ------------------ | ---------------------------------------------- |
| `tokens`                | 1 · Tokens         | One token per line, with its span              |
| `ast`                   | 2 to 5             | The syntax tree as S-expressions               |
| `symbols`               | 6 · Symbol table   | Which declaration each use of a name refers to |
| `types`                 | 7 · Types          | The type of every declaration                  |
| `check`                 | 8 · Flow           | `ok` when the program is valid                 |
| `bytecode`              | 10 to 13           | The canonical bytecode disassembly             |
| `run`                   | 14 and 15          | What the program prints when your VM runs it   |
| `bytecode -O`, `run -O` | 16 · Optimisations | The same, with the optimiser enabled           |

The mode line must be exactly one of those nine. Anything else is a usage error.

| Exit code | Meaning                                                                              |
| --------- | ------------------------------------------------------------------------------------ |
| `0`       | Success. stdout holds the mode's result.                                             |
| `64`      | Unknown mode. stderr: `error: unknown mode 'X'` (X is the whole line). Empty stdout. |
| `65`      | Compile error (lexical, syntax, or semantic). Diagnostics on stderr. Empty stdout.   |
| `70`      | Runtime error (`run` modes). stdout keeps whatever the program had already printed.  |

These numbers follow the [sysexits](https://man.freebsd.org/cgi/man.cgi?query=sysexits "BSD exit-code convention: 64 usage error, 65 bad input data, 70 internal software error") convention, which _clox_ also uses. A compile diagnostic always starts like this:

```text
LINE:COLUMN: error: message
```

Tests compare stdout **byte for byte** and look for the diagnostic inside stderr. Never write debug messages to stdout.

```mermaid
---
title: Each mode stops the pipeline at a different phase
---
flowchart LR
  src[Source code] --> lex[Lexer] --> parse[Parser] --> names[Names] --> types[Types] --> flow[Flow] --> opt[Optimiser -O] --> gen[Code generator] --> vm[VM]
  lex -.-> m1[tokens]
  parse -.-> m2[ast]
  names -.-> m3[symbols]
  types -.-> m4[types]
  flow -.-> m5[check]
  gen -.-> m6[bytecode]
  vm -.-> m7[run]
```

Each mode runs the phases **up to its own** and stops. For example, `symbols` does not check types, but `bytecode` and `run` check everything before generating code.

### Mini at a glance

```text
// Line comments
fn fact(n: int) -> int {
  if n <= 1 { return 1; }
  return n * fact(n - 1);
}

fn twice(f: fn(int) -> int, x: int) -> int {
  return f(f(x));
}

fn inc(n: int) -> int { return n + 1; }

let total = 0;          // inferred type: int
let ready: bool;        // declared without a value
ready = total < 10;
while ready {
  total = total + fact(3);
  ready = total < 10;
}
print total;            // 12
print twice(inc, 5);    // 7
print inc;              // <fn inc>
```

- Types: `int` (32-bit signed integer), `bool`, and function types such as `fn(int, bool) -> int` or `fn(int)` (no return value).
- Functions are declared only at the top level and are **first-class values**: they can be stored in variables, passed, returned, compared with `==`, and printed as `<fn name>`.
- Top-level statements form the main program, `<main>`. Functions **do not capture** variables of the main program: there are no closures.
- There are no strings, arrays, `break`, or syntax-error recovery. The language is small on purpose, so your effort goes into the compiler phases.

### Complete grammar

This is all of Mini's syntax in [EBNF](https://www.iso.org/standard/26153.html "Standard notation for describing grammars"). The right column shows the stage that implements it.

```text
program    = { fn_decl | statement } EOF ;                        (2–5)
fn_decl    = "fn" IDENT "(" [ param { "," param } ] ")"
             [ "->" type ] block ;                                (5)
param      = IDENT ":" type ;                                     (5)
type       = "int" | "bool"                                       (3)
           | "fn" "(" [ type { "," type } ] ")" [ "->" type ] ;   (5)
block      = "{" { statement } "}" ;                              (3)
statement  = "let" IDENT ( ":" type [ "=" expr ] | "=" expr ) ";" (3)
           | IDENT "=" expr ";"                                   (3)
           | "print" expr ";"                                     (2)
           | "if" expr block [ "else" ( if_stmt | block ) ]       (4)
           | "while" expr block                                   (4)
           | "return" [ expr ] ";"                                (5)
           | block                                                (3)
           | expr ";" ;                                           (2)
expr       = or ;
or         = and { "||" and } ;                                   (2)
and        = equality { "&&" equality } ;                         (2)
equality   = comparison { ( "==" | "!=" ) comparison } ;          (2)
comparison = term { ( "<" | "<=" | ">" | ">=" ) term } ;          (2)
term       = factor { ( "+" | "-" ) factor } ;                    (2)
factor     = unary { ( "*" | "/" | "%" ) unary } ;                (2)
unary      = ( "-" | "!" ) unary | call ;                         (2)
call       = primary { "(" [ expr { "," expr } ] ")" } ;          (5)
primary    = INT | "true" | "false" | IDENT | "(" expr ")" ;      (2)
```

A statement that starts with an identifier **immediately** followed by `=` is an assignment; any other statement starting with an identifier is an expression.

### Integers

`int` is a 32-bit two's complement integer. Operations **wrap around** (overflow is not an error): `2147483647 + 1` is `-2147483648`. Division truncates toward zero and `%` takes the sign of the dividend. Dividing or taking `%` by zero is a runtime error. Stages 14 and 16 explain how to get this in each language.

## Stage 1: the lexer

The **lexer** turns text into a sequence of [tokens](https://en.wikipedia.org/wiki/Lexical_analysis#Token "The smallest meaningful unit: a keyword, a name, a number, or a symbol"). It is the only phase that looks at characters; every other phase works with tokens. If you record positions carefully here, every compiler error can point to the exact spot.

### Lexical rules

- **Whitespace**: space, tab, `\r`, and `\n` separate tokens and are discarded.
- **Comments**: `//` to the end of the line. Discarded. Any text is allowed inside a comment, including UTF-8.
- **Identifiers**: an ASCII letter or `_`, followed by letters, digits, or `_`. Case-sensitive: `Int` is an identifier.
- **Keywords** (11): `fn let if else while return print true false int bool`. An identifier that _contains_ a keyword, such as `iffy`, is still an identifier.
- **Integers**: one or more decimal digits. Leading zeros are accepted (`007`). The value must be at most `2147483647`. There are no negative literals: `-5` is two tokens.
- **Symbols** (23): `+ - * / % ! = == != < <= > >= && || ( ) { } , ; : ->`.
- **Maximal munch**: when two characters form a two-character symbol, that symbol wins. `<=` is one token, `<-` is two (`<` and `-`). `12abc` is the integer `12` followed by the identifier `abc`.

### Positions

- Lines and columns start at 1. The column counts **bytes** from the start of the line; a tab counts as one column. Outside comments everything is ASCII, so in practice bytes and characters agree.
- A token's span runs from its first character to the position **just after** its last one (exclusive end). `let` at the start of line 1 covers `1:1-1:4`.
- There is always a final `eof` token whose start and end are equal, at the position where the next character would go. If the source ends with `\n`, `eof` sits at column 1 of the following line.

### Output of the `tokens` mode

One token per line, in order: `START-END KIND TEXT`. The kind is `keyword`, `identifier`, `integer`, or `symbol`, and the text is exactly what appears in the source. The last line is `eof`, with no text.

```text
tokens
let answer: int = 42;
```

```text
1:1-1:4 keyword let
1:5-1:11 identifier answer
1:11-1:12 symbol :
1:13-1:16 keyword int
1:17-1:18 symbol =
1:19-1:21 integer 42
1:21-1:22 symbol ;
2:1-2:1 eof
```

For empty source the output is only `1:1-1:1 eof`.

### Lexical errors

At the first error the lexer stops: stdout stays empty, stderr gets the diagnostic, and the program exits with `65`.

| Situation                                    | Message                        |
| -------------------------------------------- | ------------------------------ |
| Visible ASCII character that starts no token | `unexpected character '@'`     |
| Any other byte: non-ASCII or control         | `invalid character`            |
| Integer larger than `2147483647`             | `integer literal out of range` |

The position is that of the offending character, or the start of the literal. A lone `&` or `|` does not exist in Mini:

```text
tokens
print a & b;
```

```text
1:9: error: unexpected character '&'
```

For `let café = 1;` the error is `1:8: error: invalid character`: the `é` is at column 8. For `print 2147483648;` it is `1:7: error: integer literal out of range`. From stage 9 on, diagnostics also get context; for now the first line is enough.

### How to implement it

1. Read stdin **as bytes**. Split off the mode line and validate the mode before lexing. In TypeScript, `readFileSync(0).toString("latin1")` makes each byte one character, so columns match the contract; see [how to read stdin](ref:read-stdin "Reading all of standard input in your language").
2. Walk the text with an index and keep `line` and `column`. Advance the column for every byte you consume; on `\n`, increment the line and reset the column to 1.
3. Before each token, skip whitespace and comments in a single loop (there may be several in a row).
4. For symbols, look at the next two characters first, then one.
5. For integers, accumulate the value and stop as soon as it exceeds `2147483647`: a 30-digit number must not overflow your variable.
6. Store each token's kind, text, and span. Later stages need them for error messages.

### Getting started and testing locally

Your language's starter already reads stdin, splits off the mode line, and fails on purpose with `error: implementa ...` and exit code 1. That is why **every test fails at first**: this is expected. From the project root, build with the `build` command in `shipcode.yml` (if there is one) and run the `run` command with some input:

```sh
# Rust and C++: run the build from shipcode.yml first
printf 'tokens\nlet x = 1;\n' | ./.shipcode/app
# TypeScript
printf 'tokens\nlet x = 1;\n' | node src/index.ts
echo "exit code: $?"
```

Once the output matches, run `shipcode test` to run the tests in the cloud and `shipcode submit` to record the stage. Every run re-tests all earlier stages, so the `tokens` format must stay the same until the end.

### When something fails

- **Columns off by one**: you probably count from 0, or the span end is not exclusive.
- **`eof` on the wrong line**: remember that when the source ends with `\n`, `eof` is on the next line.
- **`<=` shows up as two tokens**: check two-character symbols before one-character ones.
- **The unknown-mode test fails**: the message goes to stderr, stdout stays empty, and the exit code is 64.
- **Output looks right but the test fails**: check the final newline and make sure nothing extra goes to stdout.

### Acceptance criteria

- ✅ Prints each token of a declaration with its span.
- ✅ Recognises all 23 operators and punctuation symbols.
- ✅ Prefers two-character symbols even without spaces.
- ✅ Tells the 11 keywords apart from identifiers that contain them.
- ✅ Reads integers, including leading zeros and the maximum `2147483647`, and splits `12abc` into two tokens.
- ✅ Skips comments (UTF-8 included) and blank lines; a tab counts as one column.
- ✅ Empty source prints only `1:1-1:1 eof`.
- ✅ Without a final newline, `eof` sits right after the last character.
- ✅ Reports `unexpected character` for `@` and for a lone `&`.
- ✅ Reports `integer literal out of range` for `2147483648`.
- ✅ Reports `invalid character` for non-ASCII text outside comments.
- ✅ Rejects an unknown mode with `error: unknown mode '...'` and exit code 64.
