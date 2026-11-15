# {{project_name}}

Starter de Shipcode para construir **mygrep**, tu propio grep, en Python.
English version below.

## Qué construyes

Una herramienta de línea de comandos que se usa como grep:
`mygrep [OPCIÓN]... PATRÓN [ARCHIVO]...`. Recibe argumentos reales, lee stdin
y archivos reales, escribe las líneas seleccionadas en stdout y los
diagnósticos en stderr, y termina con 0 (seleccionó al menos una línea),
1 (no seleccionó ninguna) o 2 (hubo un error). Cada etapa de la guía agrega una
parte de ese contrato; las pruebas de las etapas anteriores se siguen
ejecutando.

## Archivos

- `main.py`: punto de entrada; aquí empiezas.
- `harness/run.sh`: arnés de pruebas. **No lo modifiques**: las pruebas dependen de él.
- `shipcode.yml`: comandos que usa Shipcode (`run` siempre es `sh harness/run.sh`).

## Requisitos

- Python 3.10 o posterior (`python3`).
- Linux o macOS con un shell POSIX (`sh`) y las utilidades estándar que usan
  el arnés y los escenarios: `mktemp`, `printf`, `cat`, `mkdir`, `tr`, `head`,
  `tail`, `yes`, `sort`, `wc`.

## Compilar y probar a mano

No hay paso de compilación. Prueba el programa directamente:

```sh
printf 'sol\nluna\ngirasol\n' | python3 main.py sol
```

## Cómo funcionan las pruebas

Cada prueba es un **escenario**: un script POSIX `sh` que Shipcode envía por
stdin a `sh harness/run.sh`. El arnés crea un directorio temporal vacío, pone
tu programa en el `PATH` con el nombre `mygrep`, fija `LC_ALL=C`, `TZ=UTC` y un
`HOME` temporal, ejecuta el escenario con `sh -e` (stdin `/dev/null`, salvo que
el escenario use una tubería o una redirección) y borra el directorio al
terminar. Se compara byte a byte la salida estándar completa del escenario y
su código de salida. Los escenarios crean sus archivos con `printf` y muestran
los códigos con `|| echo "exit=$?"`.

Para ejecutar un escenario en local, guárdalo en un archivo y pásalo al arnés:

```sh
cat > escenario.sh <<'EOF'
printf 'sol\nluna\ngirasol\n' | mygrep sol
printf 'uno\n' | mygrep dos || echo "exit=$?"
EOF
sh harness/run.sh < escenario.sh; echo "arnés: $?"
```

Con la etapa 1 lista verás `sol`, `girasol`, `exit=1` y `arnés: 0`.

## `shipcode test` y `shipcode submit`

- `shipcode test` sube tu proyecto y ejecuta, en un sandbox Linux sin
  internet, las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra la etapa cuando sus pruebas pasan.

## Primer resultado esperado

El starter está incompleto a propósito: `mygrep` escribe
`error: implementa mygrep ...` en stderr y sale con 1, así que todas las
pruebas fallan hasta que implementes la etapa 1.

## Bibliotecas permitidas

Solo la biblioteca estándar de Python. **No uses `re`** ni otro motor de expresiones regulares: el motor de patrones es parte del proyecto. Trabaja con bytes (`sys.stdin.buffer`, `sys.stdout.buffer`, `open(ruta, "rb")`, `os.fsencode`): el contrato compara bytes, no caracteres. Las búsquedas de subcadenas como `in` o `bytes.find` sí están permitidas.

---

# {{project_name}} (English)

Shipcode starter to build **mygrep**, your own grep, in Python.

## What you build

A command-line tool used like grep: `mygrep [OPTION]... PATTERN [FILE]...`.
It receives real arguments, reads real stdin and files, writes the selected
lines to stdout and diagnostics to stderr, and exits with 0 (at least one line
selected), 1 (no line selected) or 2 (an error happened). Each guide stage adds
one part of that contract; the tests of earlier stages keep running.

## Files

- `main.py`: entry point; start here.
- `harness/run.sh`: test harness. **Do not modify it**: the tests depend on it.
- `shipcode.yml`: commands used by Shipcode (`run` is always `sh harness/run.sh`).

## Requirements

- Python 3.10 or later (`python3`).
- Linux or macOS with a POSIX shell (`sh`) and the standard utilities used by
  the harness and the scenarios: `mktemp`, `printf`, `cat`, `mkdir`, `tr`,
  `head`, `tail`, `yes`, `sort`, `wc`.

## Build and try it by hand

There is no build step. Try the program directly:

```sh
printf 'sol\nluna\ngirasol\n' | python3 main.py sol
```

## How the tests work

Each test is a **scenario**: a POSIX `sh` script that Shipcode sends on stdin
to `sh harness/run.sh`. The harness creates an empty temporary directory, puts
your program on the `PATH` as `mygrep`, sets `LC_ALL=C`, `TZ=UTC` and a
temporary `HOME`, runs the scenario with `sh -e` (stdin `/dev/null` unless the
scenario uses a pipe or a redirection) and deletes the directory afterwards.
The scenario's whole standard output and its exit status are compared byte for
byte. Scenarios create their files with `printf` and show statuses with
`|| echo "exit=$?"`.

To run a scenario locally, save it to a file and pass it to the harness:

```sh
cat > scenario.sh <<'EOF'
printf 'sol\nluna\ngirasol\n' | mygrep sol
printf 'uno\n' | mygrep dos || echo "exit=$?"
EOF
sh harness/run.sh < scenario.sh; echo "harness: $?"
```

Once stage 1 is done you will see `sol`, `girasol`, `exit=1` and `harness: 0`.

## `shipcode test` and `shipcode submit`

- `shipcode test` uploads your project and runs, in a Linux sandbox without
  internet access, the tests of the current stage and of every earlier stage.
- `shipcode submit` records the stage once its tests pass.

## Expected first result

The starter is unfinished on purpose: `mygrep` writes
`error: implementa mygrep ...` to stderr and exits 1, so every test fails until
you implement stage 1.

## Allowed libraries

Only Python's standard library. **Do not use `re`** or any other regular-expression engine: the pattern engine is part of the project. Work with bytes (`sys.stdin.buffer`, `sys.stdout.buffer`, `open(path, "rb")`, `os.fsencode`): the contract compares bytes, not characters. Substring searches such as `in` or `bytes.find` are allowed.
