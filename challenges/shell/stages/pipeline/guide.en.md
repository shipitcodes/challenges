## Chained pipelines

You already connect two commands with one pipe. Now you generalize to any number: `printf 'c\na\nb\n' | sort | head -n 2`. The logic is the same, but with many processes and many descriptors it is easy to leave one copy open, and a single one is enough to hang the chain.

### Mental model: a row of processes

For $N$ commands you need $N - 1$ pipes. Command $i$ reads from the previous pipe (except the first) and writes into the next one (except the last):

```mermaid
---
title: Three commands, two pipes
---
flowchart LR
  a[printf] -- pipe 1 --> b[sort]
  b -- pipe 2 --> c[head -n 2]
  c --> out[shell stdout]
```

You do not need to create every pipe up front. Remembering the read end of the previous pipe is enough:

```text
input = the shell's stdin
for each command i:
    if it is not the last: create a pipe (read, write)
    launch the command with stdin = input and stdout = write (or the shell's stdout if it is the last)
    in the shell: close input (if it was a pipe) and write
    input = read
wait for every process
```

This way the shell never holds more than two or three pipe descriptors at once, and each child keeps only the two it uses.

### This stage's contract

- A line may hold any number of commands separated by `|`; they all run at the same time.
- The shell waits for **all** of them and `$?` is the last one's status.
- Each reader gets end of file when its writer ends, and each writer stops when its reader exits: if `head` ends, the whole chain stops (`yes | cat | cat | head -n 1`).
- A built-in may sit at any position. An `echo` in the middle ignores its input and writes into the next pipe.
- An unknown command in the middle reports `command not found`; the others still run, the next one gets end of file and the chain does not hang.
- Quotes work the same in every command of the chain.

Example:

```sh
printf 'c\na\nb\n' | sort | head -n 2
echo chain | cat | cat | tr a-z A-Z
true | true | false
echo $?
echo 'one two three' | tr ' ' '\n' | sort | tr '\n' ,
echo
```

```text
a
b
CHAIN
1
one,three,two,
```

### How to implement it

1. Turn your one-pipe code into a loop over the list of commands, as in the pseudocode.
2. Keep the PIDs of all children and wait for them in order; the status that matters is the last one's.
3. In each child, close every pipe descriptor that is not its fd 0 or fd 1. In C, a descriptor without close-on-exec reaches the executed program; create pipes with `pipe2(O_CLOEXEC)` or close them explicitly.
4. If a command cannot run, still close the ends that belonged to it so the next one is not left waiting.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
yes | cat | cat | head -n 1
printf 'ignored\n' | echo middle | tr a-z A-Z
echo a | shipcode-no-such-command | cat
echo $?
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `every-process-sees-end` or `three-commands` hang: some child inherits the write end of a pipe that is not its own.
- `early-exit-closes-chain` hangs: a middle `cat` keeps an extra read end and `yes` never gets `SIGPIPE`.
- `waits-for-every-command` does not find `marker.txt`: you only wait for the last process.
- `not-found-in-the-middle` hangs: when a command fails you do not close its ends.

### Acceptance criteria

- Chains three commands.
- Chains ten commands.
- The status is the last command's in the chain.
- Every reader gets end of file.
- When the last command exits, the whole chain ends.
- An `echo` in the middle writes into the next pipe.
- Waits for every command in the chain.
- Quoted arguments work in several stages.
- An unknown command in the middle does not block the chain.
