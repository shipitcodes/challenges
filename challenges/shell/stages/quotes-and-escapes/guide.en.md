## Quotes and escapes

Your shell already splits words, expands variables and runs programs through its own `PATH`. But it still cannot pass an argument containing spaces, or write a literal `$`. In this stage you add the POSIX [quoting rules](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_02 "POSIX section that defines quotes and the backslash"): single quotes, double quotes and backslash. They are the difference between `./args a b` (two arguments) and `./args 'a b'` (one).

### Mental model: a reader with states

Quotes are not part of the word: they change **how** what follows is read, and then they disappear. Your reader moves between states while it accumulates the current word:

```mermaid
---
title: Word reader states
---
stateDiagram-v2
  [*] --> Normal
  Normal --> Single: single quote
  Single --> Normal: single quote
  Normal --> Double: double quote
  Double --> Normal: double quote
  Normal --> Escape: backslash
  Escape --> Normal: one literal character
  Double --> DoubleEscape: backslash
  DoubleEscape --> Double: escaped character
```

Quoted and unquoted parts that touch form **a single** word: `a'b c'"d e"f` is the word `ab cd ef`.

### This stage's contract

- **Single quotes** `'...'`: everything inside is literal, including spaces, `$`, `\`, `#` and double quotes. They end at the next single quote.
- **Double quotes** `"..."`: the content is literal, except that:
  - `$?` and `$NAME` expand, and the result stays inside the same word even if it has spaces;
  - `\` followed by `$`, `"`, `\` or `` ` `` produces that character; before any other character the backslash is kept (`"e\f"` is `e\f`).
- **Backslash** outside quotes: the next character is literal and the backslash disappears (`a\ b` is the single word `a b`; `\\` is `\`).
- `''` and `""` produce an **empty argument**. The previous stage's rule still applies only to unquoted words: `$NOPE` disappears, but `"$NOPE"` is an empty argument.
- A quoted or escaped `#` does not start a comment.
- Quotes also protect the operators of the coming stages: `'|'`, `"<"`, `\>` and `'&'` will always be text.
- In an assignment, the name and the `=` are unquoted; the value may be quoted: `MSG="it's  fine"`.
- An expansion's result is never parsed again: if a variable contains quotes, they are text.
- An unterminated quote at the end of the line is a **syntax error**: write a message containing `syntax error` to stderr, do not run that line, and end the shell with status 2. Earlier lines have already run. (In interactive mode, report the error and continue.)
- Not required: glob expansion (`*`, `?`, `[`), tilde (`~`), command substitution or `$'...'`. The tests do not use those characters unquoted.

Example with the `args` helper, which prints each argument in brackets:

```sh
### setup
cat > args <<'EOF'
#!/bin/sh
for a in "$@"; do printf '[%s]\n' "$a"; done
EOF
chmod +x args
### script
X='hello world'
./args "$X" '$X' a\ b "" end
printf '%s|%s\n' 'left side' "right side"
```

```text
[hello world]
[$X]
[a b]
[]
[end]
left side|right side
```

### How to implement it

1. Add a "this word had quotes" flag to your reader, next to the accumulated text; it decides whether an empty word is kept.
2. On `'`, copy characters without interpreting them up to the next `'`. If the line ends first, it is a syntax error.
3. On `"`, copy characters up to the next `"`, but expand `$` and handle `\` according to the rules above.
4. On `\` outside quotes, copy the next character as is.
5. Expand while you read, not in a later pass over the text: that way you never confuse a literal `$` with one that had to be expanded.
6. A syntax error is detected before running anything from that line.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
echo 'a  b' "c   d" e\ f
echo '#not a comment' # this is one
X="two  spaces"
echo "[$X]" '[$X]'
echo 'never closed
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

You should see three output lines and `exit=2` because of the unterminated quote.

### If something fails

- `[ab cd ef]` comes out split into several words: you end the word when a quote closes instead of continuing to accumulate.
- `[]` does not appear for `''`: you treat a quoted empty word like an unquoted empty expansion.
- `[$X]` comes out as `[]`: you are expanding inside single quotes.
- `[c\d]` comes out as `[cd]`: inside double quotes, `\` only escapes `$`, `"`, `\` and `` ` ``.
- The unterminated-quote test gives 0: you run the incomplete line or do not exit with status 2.

### Acceptance criteria

- Single quotes keep spaces.
- Double quotes keep spaces.
- Adjacent quoted and unquoted parts form one word.
- `''` and `""` produce empty arguments.
- A backslash escapes the next character.
- Nothing is special inside single quotes.
- Double quotes expand variables without splitting them.
- Escapes `\"`, `\\` and `\$` inside double quotes.
- A quoted or escaped `#` is not a comment.
- `"$NOPE"` keeps an empty argument; `$NOPE` disappears.
- `printf` receives its format in quotes.
- An assignment accepts quoted values.
- An unterminated single quote is a syntax error (status 2).
- An unterminated double quote is a syntax error (status 2).
