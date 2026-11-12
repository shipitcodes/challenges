## PATH lookup

Until now you let your language find programs. Now your shell has variables of its own, so the lookup must use **its** `PATH`, the one the script just changed with an assignment. In this stage you write that lookup and learn to tell apart two failures that look alike: "does not exist" (127) and "exists, but cannot be run" (126).

### Mental model: an ordered walk

`PATH` is a list of folders separated by `:`. For a name without `/`, the shell tries each folder in order and keeps the **first** candidate that is a regular file with execute permission. Built-ins are checked before looking at `PATH`: an `echo` file in a `PATH` folder never replaces the built-in `echo`.

```mermaid
---
title: How a name is resolved
---
flowchart TD
  start([word 1]) --> builtin{built-in?}
  builtin -- yes --> run_builtin[run it in the shell]
  builtin -- no --> slash{contains a slash?}
  slash -- yes --> exec_direct[exec that path]
  slash -- no --> loop[next PATH folder]
  loop --> candidate{is folder/name an executable regular file?}
  candidate -- yes --> exec_found[exec folder/name]
  candidate -- no --> more{folders left?}
  more -- yes --> loop
  more -- no --> notfound[command not found, 127]
```

### This stage's contract

- For a name **without** `/` that is not a built-in:
  - take the current value of the shell's `PATH` variable and split it on `:`; an empty entry (for example at the end of `PATH=$PATH:`) means the current directory;
  - for each entry, in order, the candidate is `entry/name`; accept it if it is a [regular file](ref:file-type "Reads a file's type and permissions") with [execute permission](ref:check-executable "Checks whether the process may execute the file"); folders and files without permission are skipped;
  - run the first accepted candidate; `argv[0]` is still the name as written;
  - if none works (or `PATH` does not exist), write `NAME: command not found` to stderr and set the status to 127.
- For a name **with** `/` there is no search: that path is run.
  - If it does not exist: `NAME: No such file or directory` and status 127.
  - If it exists but cannot be run (permission missing, or it is a folder): `NAME: Permission denied` and status 126.
- A `PATH` change applies from the next command. Since `PATH` comes from the environment it stays exported: children receive the new value too.
- From this stage on, do not use functions that search for you (`execvp`, `execlp`, `posix_spawnp`, `execvpeZ`, `exec.LookPath`, `exec.Command` with a name without `/`, `Command::new` with a name without `/`). Resolve the path and run it with `execve`/`execv` or by giving the full path to your API.

Example: `bin1/tool` exists without execute permission and `bin2/tool` has it.

```sh
### setup
mkdir bin1 bin2
printf '#!/bin/sh\necho tool from bin1\n' > bin1/tool
printf '#!/bin/sh\necho tool from bin2\n' > bin2/tool
chmod +x bin2/tool
printf 'echo should not run\n' > notes.sh
### script
PATH=$PWD/bin1:$PWD/bin2:$PATH
tool
./notes.sh
echo $?
shipcode-no-such-command
echo $?
```

```text
tool from bin2
126
127
```

And on stderr: `./notes.sh: Permission denied` and `shipcode-no-such-command: command not found`.

### How to implement it

1. Write a `lookup(name)` function that takes the `PATH` from your variables and returns the path found or "not found".
2. For each candidate, check the file type (regular) and execute permission (`access(path, X_OK)` in C and Zig, `syscall.Access` in Go, the mode from `fs::metadata` in Rust).
3. If `lookup` fails, report 127 without creating a child (or in the child, before `exec`, ending with `_exit(127)`).
4. For paths with `/`, interpret the `exec` error: `ENOENT` is 127; `EACCES` (also when trying to run a folder) is 126. Write the messages with the contract's exact text, not your language's error message: Go writes `no such file or directory` in lowercase and Rust appends `(os error 2)`.

Note for Go: `os/exec` refuses programs found through relative `PATH` entries (`ErrDot`). If you build the path yourself (`./here`) and use `syscall.ForkExec` or an `exec.Cmd` with an already resolved `Path`, there is no problem.

### Test locally

```sh
cat > /tmp/scenario.sh <<'END'
### setup
mkdir bin1
cat > bin1/hello <<'EOF'
#!/bin/sh
echo hello from bin1
EOF
chmod +x bin1/hello
### script
PATH=$PWD/bin1:$PATH
hello
./hello
echo $?
./bin1
echo $?
END
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- It still finds `tool from bin1`: you do not check execute permission, or you use your language's lookup.
- `skips-directories` fails with 126: you accept a folder as a candidate.
- `missing-everywhere-is-127` prints the file: your lookup uses the process's original `PATH`, not the one in your variables.
- `children-inherit-path` fails: the new `PATH` does not reach the child's environment.
- `fake echo` shows up: you search `PATH` before checking built-ins.

### Acceptance criteria

- Finds a program in a `PATH` folder.
- The first match wins and a new `PATH` applies immediately.
- Skips files without execute permission.
- Skips folders named like the command.
- If no `PATH` folder has it: message and 127.
- An empty `PATH` entry is the current directory.
- A name containing `/` is not searched in `PATH`.
- A file without execute permission gives 126.
- Running a folder gives 126.
- Built-ins take precedence over `PATH`.
- Children receive the modified `PATH`.
