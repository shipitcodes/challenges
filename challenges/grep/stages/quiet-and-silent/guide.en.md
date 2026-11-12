## Quiet mode and exit precedence

You already have every output mode: lines, `-c` and `-l`. This stage adds the
two flags used in scripts: `-q` (print nothing, just tell me whether it is
there) and `-s` (do not show me file errors). With them, the rule that decides
the exit status is complete.

### Mental model: the exit status is the answer

In a script, `mygrep -q` is not used for its output but to ask a question:

```sh
if mygrep -qs PermitRootLogin sshd.conf; then echo "configurado"; fi
```

That is why `-q` may finish as soon as it knows the answer: with the first
selected line it already knows the result is 0, even if a file failed before.
Without `-q`, every operand must be processed and an error wins.

```mermaid
---
title: How the exit status is decided
---
flowchart TD
  start[Arguments] --> usage{Usage error or invalid pattern?}
  usage -- yes --> two[Status 2, nothing read]
  usage -- no --> read[Process operands in order]
  read --> q{-q and a selected line?}
  q -- yes --> zero[Status 0 immediately]
  q -- no --> done[End of operands]
  done --> err{Any file error?}
  err -- yes --> two2[Status 2]
  err -- no --> sel{Any selected line?}
  sel -- yes --> zero2[Status 0]
  sel -- no --> one[Status 1]
```

### This stage's contract

- **`-q`:** writes nothing to stdout, in any mode (`-qc`, `-ql` and `-qn` print
  nothing either). As soon as the first line is selected, it exits `0` without
  opening the remaining operands; so in `mygrep -q x a.txt falta.txt`, if
  `a.txt` matches, the missing `falta.txt` is never reported.
- **`-q` without a selected line:** exits `2` if any file error happened and `1`
  otherwise.
- **`-s`:** hides the messages of file errors: missing file, directory without
  `-r` and read errors. **It does not change the status:** the error still
  counts and the result is `2`.
- **`-s` does not hide** usage errors (unknown option, missing pattern) nor,
  later on, the binary-file notice.
- **Full precedence:**
  1. usage error or invalid pattern → `2`, no input read;
  2. with `-q`, the first selected line → `0` immediately;
  3. any file error → `2`;
  4. any selected line → `0`;
  5. otherwise → `1`.
- **Mode priority:** `-q` > `-l` > `-c` > lines.

### Examples

A match with `-q` beats an earlier error (the message is printed, because the
error happened first):

```sh
printf 'x\n' > a.txt
mygrep -q x falta.txt a.txt 2>err.txt && echo "exit=0"
cat err.txt
```

```text
exit=0
mygrep: falta.txt: No such file or directory
```

`-s` silences the message, not the status:

```sh
printf 'x\n' > a.txt
mygrep -s x falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
```

```text
a.txt:x
exit=2
```

### Edge cases

- `-qs` in an `if` tells three cases apart: found (`0`), not found (`1`) and
  missing file (`2`), printing nothing.
- `-s -Y x` is still a usage error with a message.
- `-q` with stdin: it finishes when it finds the line, even if input remains
  unread.

### How to implement it

1. When a line is selected and `-q` is active, flush stdout (there will be
   nothing, but keep the habit) and exit `0` right there.
2. Route file errors through one function that marks "an error happened" and
   writes the message only when `-s` is off.
3. Keep the usage message on a separate path: it does not go through that
   function.

### Try it locally

```sh
cat > s6.sh <<'EOF'
printf 'PermitRootLogin no\n' > sshd.conf
if mygrep -qs PasswordAuth sshd.conf; then echo "configurado"; else echo "estado=$?"; fi
if mygrep -qs PermitRootLogin otro.conf; then echo "configurado"; else echo "estado=$?"; fi
EOF
sh harness/run.sh < s6.sh
```

Expected: `estado=1` and `estado=2`.

### When a test fails

- **The `falta.txt` message appears after a match with `-q`:** you did not stop
  at the first selected line.
- **`-s` changes the status to 0 or 1:** `-s` only hides the message.
- **`-qc` prints a number:** `-q` sits above every mode.
- **The usage error disappears with `-s`:** `-s` only affects file errors.

### Acceptance criteria

- `quiet-match-exit-0`: `-q` prints nothing and exits 0 on a match.
- `quiet-no-match-exit-1`: `-q` without matches exits 1.
- `quiet-match-beats-earlier-error`: with `-q`, a match beats an earlier error.
- `quiet-stops-at-first-match`: `-q` stops at the first match and opens no more
  files.
- `quiet-error-without-match-exits-2`: with `-q`, an error and no match exits 2.
- `silent-hides-missing-file-message`: `-s` hides the message; the status stays 2.
- `silent-keeps-output-and-status`: `-s` keeps normal output and status 2.
- `silent-hides-directory-message`: `-s` also hides `Is a directory`.
- `silent-does-not-hide-usage-errors`: `-s` does not hide usage errors.
- `quiet-overrides-other-output`: `-q` suppresses the output of `-c`, `-l` and
  `-n`.
- `quiet-in-shell-condition`: `mygrep -qs` in an `if` tells found, absent and
  error apart.
