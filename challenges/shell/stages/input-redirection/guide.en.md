## Input redirection

You already redirect stdout and stderr. The last member of the family is input: `sort < fruits.txt` makes `sort` read the file as if it were its stdin. With `<` and `>` together, your shell can build everyday combinations: `sort < data.txt > sorted.txt` or `head -n 1 < log.txt | tr a-z A-Z`.

### Mental model

It is the previous stage's mechanism applied to descriptor 0: you [open](ref:open-file "Opens a file and returns a descriptor") the file for reading and place it at descriptor 0 with [dup2](ref:duplicate-descriptor "Makes one descriptor refer to the same open file as another"). The program does not know where the bytes come from: it reads its stdin as usual.

```mermaid
---
title: "sort < fruits.txt | head -n 2"
---
flowchart LR
  file[(fruits.txt)] -- fd 0 --> sort[sort]
  sort -- pipe --> head[head -n 2]
  head --> out[shell stdout]
```

### This stage's contract

- `< FILE` (unquoted, spaces optional) opens the file for reading as the command's stdin.
- It may appear anywhere (`< fruits.txt head -n 1`) and be combined with `>`, `>>`, `2>` and `2>&1` in the same command; they all apply from left to right.
- In a pipeline, `<` on the first command replaces the shell's stdin; on another command it replaces the incoming pipe (`echo ignored | cat < fruits.txt` prints the file).
- If the file does not exist or cannot be read: the message `FILE: No such file or directory` (or `Permission denied`) on stderr, the command **does not run** and its status is 1.
- Built-ins that do not read stdin (such as `echo`) ignore the redirected input, but the file is still opened: if it does not exist, the command does not run and the status is 1.
- The redirection only applies to that command: the next one gets the shell's stdin again (`/dev/null` in the tests).
- `<` without a file name is a syntax error: a message containing `syntax error`, and the shell ends with status 2.

Example:

```sh
### setup
printf 'banana\napple\ncherry\n' > fruits.txt
### script
sort < fruits.txt
< fruits.txt head -n 1
tr a-z A-Z<fruits.txt | head -n 1
cat < nope.txt
echo $?
```

```text
apple
banana
cherry
banana
BANANA
1
```

stderr shows `nope.txt: No such file or directory`.

### How to implement it

1. Add `<` to your reader and store it in the same ordered list of redirections.
2. In the child, open it with `O_RDONLY` and `dup2(fd, 0)`. In Rust, `Stdio::from(File::open(...)?)`; in Go, the file goes in `ProcAttr.Files[0]` or `Cmd.Stdin`.
3. For a built-in in the shell, still open the file (to detect the error), then apply and restore as with output.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
printf 'b\na\n' > in.txt
sort < in.txt > out.txt
cat out.txt
echo ignored | cat < in.txt
echo fine < in.txt
cat
echo end
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `redirection-overrides-pipe` prints `ignored`: you connect the pipe after applying `<`, or you do not apply `<` to commands other than the first.
- `missing-input-skips-builtin` prints `hidden`: you do not try to open the file when the command is a built-in.
- `each-command-gets-fresh-stdin` hangs or prints too much: you redirected the shell's own stdin and did not restore it.

### Acceptance criteria

- `<` connects a file to standard input.
- `<` works without spaces.
- Combines `<` and `>` in one command.
- `<` may come before the command name.
- The first command of a pipeline reads from a file.
- `<` takes precedence over the incoming pipe.
- A missing input file gives a message and status 1.
- The `<` error also prevents `echo` from running.
- `echo` ignores its redirected input.
- The redirection does not stick to the next command.
- `<` without a file name is a syntax error.
