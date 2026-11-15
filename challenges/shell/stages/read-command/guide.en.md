## Read the script and split words

In this project you build a real shell: a program that reads commands, creates processes, connects pipes and redirects files. It all starts with the smallest loop: read a line, split it into words and decide what to do with them. In this stage your shell does not launch processes yet; it only understands lines and runs one built-in command, `echo`.

### How your shell is run

Your compiled program is `.shipcode/app` and supports two modes:

- `./.shipcode/app SCRIPT`: reads the file `SCRIPT` and runs its lines in order, without printing a prompt. **This is how the tests run it.** At the end of the file it exits with the status of the last command (0 if it ran none).
- `./.shipcode/app` with no arguments: reads commands from its standard input. If that input is a terminal ([isatty](https://man7.org/linux/man-pages/man3/isatty.3.html "Tells whether a file descriptor refers to a terminal")), it writes the prompt `$ ` to stderr before each line; otherwise it prints no prompt. This mode is for trying things by hand; the tests do not use it.

The script is read from a file rather than stdin for an important reason: child processes inherit the shell's standard input. If the script arrived on stdin, a command such as `cat` could swallow the rest of the script. With the file as an argument, children get the shell's standard input (`/dev/null` in the tests) and never see the script. Read the whole file and close it before running commands (or open it close-on-exec): its descriptor must not be inherited.

### The test harness

The starter includes `harness/run.sh`; do not modify it. `shipcode test` runs `sh harness/run.sh` and feeds each test's **scenario** to its stdin. The harness:

1. creates an empty temporary directory and enters its `workspace/` subfolder;
2. if the scenario starts with the line `### setup`, runs the lines up to `### script` with the system `sh` (this is how tests prepare files and helper programs);
3. saves the rest of the scenario as a file and runs `.shipcode/app <that file>` with stdin `/dev/null` and a clean environment: the system `PATH`, `HOME` (an empty temporary folder), `PWD`, `LC_ALL=C` and `TZ=UTC`;
4. copies what your shell and its children wrote to stdout and stderr, and exits with your shell's exit status.

The tests compare stdout byte for byte, the exit status and, where needed, that stderr contains some text.

Many tests create small helper scripts in `### setup`: `args` prints each argument in brackets, `code N` ends with `exit N`, `getenv NAME` shows a variable from its environment, `slow-touch FILE` waits one second and then creates `FILE`. Every scenario contains the full source of its helpers, so you can always read what they do.

### This stage's contract

- Each line of the script is a command. Lines end with `\n`; the last one may lack it and still runs.
- Words are separated by one or more spaces or tabs. Leading and trailing blanks do not count.
- A word that **starts** with `#` begins a comment: the rest of the line is ignored. A `#` inside a word (`issue#42`) is an ordinary character.
- A line that is empty, only blanks, or only a comment does nothing.
- `echo` is a built-in: it writes its arguments separated by **one** space plus a final `\n` to stdout. Without arguments it writes just `\n`. It takes no options: `-n` is printed as text.
- Any other name is, for now, an unknown command: write a line containing `NAME: command not found` to stderr and continue with the next line. In the next stage these names become real programs.

Example scenario and output:

```sh
echo   hello    world
# a comment
echo issue#42 #this is ignored
shipcode-no-such-command
echo after
```

```text
hello world
issue#42
after
```

stderr shows `shipcode-no-such-command: command not found` and the exit status is 0.

### What is not special yet

Later stages give meaning to `$`, quotes (`'`, `"`), `\`, `|`, `<`, `>` and `&`. This stage's tests do not use them, so you may treat them as ordinary characters for now. Design your reader so adding them later is easy: walk the line character by character instead of using a library `split`.

### How to implement it

1. Handle arguments: with one argument, read that whole file; with none, read stdin line by line.
2. For each line, walk the characters and accumulate the current word; a blank closes it. If a new word starts with `#`, stop.
3. If there are no words, move on. If the first word is `echo`, print the rest; otherwise report the unknown command.
4. Write `echo`'s output immediately (do not leave it in a buffer): in the next stage it will interleave with other processes' output.

Never use another interpreter (`sh -c`, `system`, `popen`) in any stage: you are the shell.

### Test locally

Build with the `build` line of your `shipcode.yml` (your starter README shows it), then:

```sh
cat > /tmp/scenario.sh <<'EOF'
echo hello   world
echo issue#42 # comment
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

The starter is intentionally unfinished: at first it ends with `error: implementa ...` on stderr and exit status 1, and every test fails. Once this stage works, run `shipcode test` and then `shipcode submit`.

### If something fails

- An extra space appears in the output: you are joining empty words; repeated blanks do not create words.
- The last line does not run: your reader drops the final text when there is no `\n`.
- `long-line` fails: you use a fixed-size buffer for the line or the words.
- The test hangs: you are reading stdin even though you received a file argument.

### Acceptance criteria

- `echo` prints its arguments separated by one space.
- Repeated spaces and tabs separate words.
- Each line is a command and they run in order.
- Blank lines and `#` comments are ignored.
- A `#` inside a word does not start a comment.
- `echo` without arguments prints an empty line.
- The last line runs even without a trailing newline.
- An empty script exits 0 with no output.
- An unknown command is reported on stderr and the script continues.
- A line longer than 4 KB works like a short one.
