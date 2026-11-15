## Built-ins and variables

Your shell already runs programs and propagates their status. Now you give it **state of its own**: a working directory you can change, variables, and an environment that children inherit. A key idea shows up here: some commands must run inside the shell's process, because a child cannot change its parent.

### Mental model: why `cd` cannot be a program

If `cd` were an external program, the shell would create a child, the child would change **its own** directory and exit. The shell would stay exactly where it was. The same goes for `exit` (it must end the shell, not a child) and for variables (they live in the shell's memory). That is why these built-in commands run without `fork`, directly in the shell process. Children you launch afterwards inherit the result: the new directory and the exported variables.

### The built-ins' contract

- `cd DIR` changes the shell's working directory with [chdir](ref:change-directory "Changes the working directory of the calling process"). `DIR` may be relative or absolute. On success the status is 0 and the `PWD` variable becomes the absolute path of the new directory (the one returned by [getcwd](ref:current-directory "Returns the absolute path of the working directory")).
- `cd` with no arguments goes to the directory in the `HOME` variable.
- If `cd` fails, it writes `cd: DIR: No such file or directory` to stderr (or `Not a directory` when it is not a folder, `Permission denied` when access is denied), sets the status to 1 and the shell continues.
- `pwd` prints the absolute path of the current directory and a `\n`. Status 0.
- `exit N` ends the shell immediately with code `N` (0–255). `exit` with no argument ends with the last status (`$?`). Nothing after it in the script runs.
- `export NAME` marks a variable as exported; `export NAME=value` assigns it and exports it. Status 0.

### The variables' contract

- A line whose words all have the form `NAME=value` is an **assignment**: it stores each variable in the shell. `NAME` starts with a letter or `_` and continues with letters, digits or `_`. The value may be empty. An assignment sets `$?` to 0.
- `$NAME` expands to the variable's value. The name is the longest run of valid characters after the `$`: in `pre-$X-post` the name is `X` because `-` is not valid. A variable without a value expands to nothing.
- A word that is empty after expansion **disappears**: it does not become an empty argument. `./args $NOPE kept` passes a single argument to `args`.
- An expansion's result is not split into words again (a POSIX shell would split it when unquoted; the tests never depend on that difference).
- At startup the shell imports every variable in its environment as an **exported** variable. Assigning an exported variable keeps it exported. A new variable is not exported until you use `export`.
- Children receive as their [environment](ref:child-environment "NAME=value list given to the new program") exactly the exported variables with their current values. So if you change `PATH` or `TZ`, the child sees the new value.
- Assignments in front of a command (`NAME=value program`) and `${NAME}` are not required; the tests do not use them.

Example (`getenv NAME` is a helper that prints `NAME=value` from its environment, or `NAME=unset`):

```sh
### setup
cat > getenv <<'EOF'
#!/bin/sh
eval "v=\${$1-unset}"
printf '%s=%s\n' "$1" "$v"
EOF
chmod +x getenv
### script
GREETING=hola
./getenv GREETING
export GREETING
./getenv GREETING
echo $GREETING and $TZ
cd /usr
pwd
echo $PWD
```

```text
GREETING=unset
GREETING=hola
hola and UTC
/usr
/usr
```

The tests run `pwd` in system folders such as `/` and `/usr` because the temporary folder's path changes on every run.

### How to implement it

1. Before launching a child, check whether the first word is a built-in; if so, run it in the shell itself.
2. Store variables in a map `name → (value, exported)`. Fill it at startup from the process environment.
3. Build each child's environment from that map (`NAME=value` for every exported variable) and pass it explicitly: `execve` in C and Zig, `Command::env_clear().envs(...)` in Rust, `ProcAttr.Env` or `Cmd.Env` in Go.
4. Recognize the assignment while reading the word: it only counts if everything before the first `=` is a valid name written literally.
5. After every successful `cd`, update `PWD` with the real directory.

A Go detail: `os.Getwd` may trust the process's `PWD` variable, which your shell does not update; `syscall.Getwd` always asks the system.

### Test locally

```sh
cat > /tmp/scenario.sh <<'EOF'
cd /
pwd
cd usr
pwd
NAME=world
echo hello $NAME
cd missing-dir
echo $?
exit 3
EOF
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

### If something fails

- `cd` changes nothing for the next command: you run it in a child.
- `GREETING=unset` appears twice: you do not pass your own environment to children, or `export` does not mark the variable.
- `TZ=UTC` appears after `TZ=Mars`: inherited variables must stay exported when reassigned.
- `[]` appears before `[kept]`: you do not remove words that ended up empty.
- `exit` does not stop the script: you run it in a child or only set a flag.

### Acceptance criteria

- `cd` changes the directory children inherit.
- `pwd` prints the absolute path after `cd /`, `cd usr` and `cd ..`.
- `cd` without arguments goes to `HOME`.
- `cd` to a missing directory reports on stderr, gives 1 and the script continues.
- `cd` updates the `PWD` variable.
- `exit 3` ends the script with status 3.
- `exit` without an argument uses the last status.
- `exit 0` succeeds after a failure.
- Assigns variables and expands them with `$NAME`.
- `$NAME` expands inside words.
- An unset variable expands to nothing and the empty word disappears.
- Only exported variables reach children.
- Variables inherited from the environment stay exported.
- An assignment sets `$?` to 0.
