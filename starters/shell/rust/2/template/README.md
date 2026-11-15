# {{project_name}}

Starter de Shipcode para construir tu propio **shell** en {{track_slug}}.

## Qué construyes

Un intérprete de comandos que lee un script (o comandos escritos a mano), lanza procesos reales con fork y exec, encadena tuberías, redirige archivos, propaga códigos de salida, sobrevive a Ctrl-C y gestiona trabajos en segundo plano. Cada etapa del proyecto agrega una de esas capacidades; la guía de cada etapa define el contrato exacto.

## Archivos

- `src/main.rs`: tu shell. Ya lee el archivo del script; todo lo demás está por implementar.
- `harness/run.sh`: el arnés de pruebas. **No lo modifiques**: las pruebas dependen de que se comporte igual en todos los lenguajes.
- `shipcode.yml`: los comandos `build` y `run` que usa Shipcode.

## Requisitos

- Rust 1.87 o posterior (`rustc`; no se usa Cargo).
- Un `sh` POSIX con `mktemp`, `env`, `cat`, `tail`, `mkdir` y `rm` (vienen con Linux y macOS).
- Las pruebas de `shipcode test` corren en Linux. Dos pruebas de la etapa de trabajos en segundo plano leen `/proc`, así que localmente solo pasan en Linux.

## Compilar y ejecutar

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs
./.shipcode/app script.sh   # ejecuta un archivo de comandos, sin prompt
./.shipcode/app             # modo manual: lee de stdin (prompt "$ " si es una terminal)
```

## Probar un escenario como lo hacen las pruebas

Cada prueba envía un escenario al arnés. Las líneas entre `### setup` y `### script` (opcionales) las ejecuta el `sh` del sistema para preparar archivos; el resto lo ejecuta tu shell:

```sh
cat > /tmp/escenario.sh <<'END'
### setup
printf 'hola desde un archivo\n' > nota.txt
### script
echo hello world
cat nota.txt
END
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

El arnés crea una carpeta temporal vacía, entra en `workspace/`, ejecuta `.shipcode/app <script>` con stdin `/dev/null` y un entorno limpio (`PATH`, `HOME`, `PWD`, `LC_ALL=C`, `TZ=UTC`), copia lo que tu shell escribió en stdout y stderr, y termina con el código de salida de tu shell. Necesita que hayas compilado antes.

## Pruebas y envío

```sh
shipcode test     # ejecuta en la nube las pruebas de la etapa actual y de las anteriores
shipcode submit   # registra tu avance cuando las pruebas pasan
```

## Bibliotecas permitidas

Usa solo la biblioteca estándar, sin crates: `std::process::Command` con `std::os::unix::process::CommandExt` (`process_group`) y `ExitStatusExt`, `std::io::pipe`, `std::fs`, `std::thread`. Rust no trae manejo de señales: se permiten declaraciones `extern "C"` mínimas de la libc (`signal` o `sigaction`, `kill`, y opcionalmente `tcsetpgrp`/`getpgrp` para el modo interactivo). La guía de la etapa de señales muestra cómo. No ejecutes comandos a través de otro shell (`sh -c`, `system`, `popen` o equivalentes): el shell eres tú.

## Estado inicial

El starter está incompleto a propósito: termina con `error: implementa ...` en stderr y código 1, así que todas las pruebas fallan al principio. Empieza por la guía de la etapa "Leer el script y separar palabras".

---

# {{project_name}} (English)

Shipcode starter to build your own **shell** in {{track_slug}}.

## What you build

A command interpreter that reads a script (or commands typed by hand), launches real processes with fork and exec, chains pipes, redirects files, propagates exit codes, survives Ctrl-C and manages background jobs. Each stage of the project adds one of those capabilities; each stage guide defines the exact contract.

## Files

- `src/main.rs`: your shell. It already reads the script file; everything else is yours to implement.
- `harness/run.sh`: the test harness. **Do not modify it**: the tests rely on it behaving the same in every language.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

## Requirements

- Rust 1.87 or later (`rustc`; Cargo is not used).
- A POSIX `sh` with `mktemp`, `env`, `cat`, `tail`, `mkdir` and `rm` (shipped with Linux and macOS).
- `shipcode test` runs on Linux. Two tests in the background jobs stage read `/proc`, so locally they only pass on Linux.

## Build and run

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs
./.shipcode/app script.sh   # runs a file of commands, no prompt
./.shipcode/app             # manual mode: reads stdin (prompt "$ " when it is a terminal)
```

## Try a scenario the way the tests do

Each test sends a scenario to the harness. The lines between `### setup` and `### script` (optional) run under the system `sh` to prepare files; the rest runs in your shell:

```sh
cat > /tmp/scenario.sh <<'END'
### setup
printf 'hello from a file\n' > note.txt
### script
echo hello world
cat note.txt
END
sh harness/run.sh < /tmp/scenario.sh; echo "exit=$?"
```

The harness creates an empty temporary folder, enters `workspace/`, runs `.shipcode/app <script>` with stdin `/dev/null` and a clean environment (`PATH`, `HOME`, `PWD`, `LC_ALL=C`, `TZ=UTC`), copies what your shell wrote to stdout and stderr, and exits with your shell's exit status. Build first.

## Tests and submission

```sh
shipcode test     # runs the current and earlier stages' tests in the cloud
shipcode submit   # records your progress once the tests pass
```

## Allowed libraries

Use the standard library only, no crates: `std::process::Command` with `std::os::unix::process::CommandExt` (`process_group`) and `ExitStatusExt`, `std::io::pipe`, `std::fs`, `std::thread`. Rust has no signal handling built in: minimal `extern "C"` declarations from libc are allowed (`signal` or `sigaction`, `kill`, and optionally `tcsetpgrp`/`getpgrp` for interactive mode). The signals stage guide shows how. Do not run commands through another shell (`sh -c`, `system`, `popen` or equivalents): you are the shell.

## Initial state

The starter is intentionally unfinished: it ends with `error: implementa ...` on stderr and exit status 1, so every test fails at first. Start with the "Read the script and split words" stage guide.
