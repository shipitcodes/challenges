# {{project_name}}

Plantilla de Shipcode para **{{challenge_slug}}** con {{track_slug}}.

## Qué construyes

Un gestor de memoria para una máquina virtual de juguete: un heap propio (un solo arreglo de bytes), un asignador de primer ajuste, objetos con cabecera y mapa de punteros, raíces en registros y pila, marcado y barrido, lista de libres, recolección automática con métricas, recolección generacional con barrera de escritura y compactación.

Tu programa lee por la entrada estándar un programa de la VM, una instrucción por línea, y escribe en la salida estándar lo que piden sus instrucciones de inspección (`print`, `walk`, `peek`, `roots`, `gc`...). Las guías de cada etapa definen la sintaxis y el formato exacto.

## Punto de entrada

`main.cpp`. Por ahora lee la entrada y termina con `error: implementa el gestor de memoria ...` en stderr y código 1. Ese fallo es intencional: las pruebas fallan hasta que implementes la primera etapa. Si divides el código en varios archivos `.cpp`, agrégalos al comando `build` de `shipcode.yml`.

## Requisitos

- `c++` con soporte de C++20 (GCC o Clang), en Linux o macOS.
- Solo la biblioteca estándar. El heap de la VM es un único bloque de bytes que reservas al leer `heap`: cabeceras, campos y cadenas viven dentro de él, en las direcciones que indica la guía. Tus estructuras auxiliares (el programa analizado, la lista de trabajo del marcado, tablas temporales) pueden usar memoria normal.

## Compilar y ejecutar un escenario

```sh
mkdir -p .shipcode && c++ -std=c++20 -Wall -Wextra -Werror -ffp-contract=off -o .shipcode/app main.cpp
printf 'heap 64\nnew r0 pi\nprint r0\nwalk\n' | ./.shipcode/app
echo "exit=$?"
```

Cuando completes la primera etapa, ese escenario imprime:

```text
r0 = @0 record 24 [nil, 0]
walk: used=24/64
  @0 record 24 [nil, 0]
  @24 free 40
exit=0
```

Los errores van a stderr con la forma `error: line N: mensaje` y terminan con código 1.

## Probar y entregar

- `shipcode test` ejecuta en la nube las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra la etapa cuando las pruebas pasan.

No hay arnés: cada prueba envía el programa de la VM por stdin al comando `run` de `shipcode.yml` y compara la salida estándar exacta, el código de salida y, en los errores, un fragmento de stderr.

---

# {{project_name}} (English)

Shipcode starter for **{{challenge_slug}}** in {{track_slug}}.

## What you build

A memory manager for a toy virtual machine: your own heap (a single byte array), a first-fit allocator, objects with a header and pointer map, roots in registers and a stack, mark and sweep, a free list, automatic collection with metrics, generational collection with a write barrier, and compaction.

Your program reads a VM program from standard input, one instruction per line, and writes to standard output whatever its inspection instructions request (`print`, `walk`, `peek`, `roots`, `gc`...). Each stage guide defines the syntax and the exact format.

## Entry point

`main.cpp`. For now it reads the input and exits with `error: implementa el gestor de memoria ...` on stderr and exit code 1. That failure is intentional: tests fail until you implement the first stage. If you split the code into several `.cpp` files, add them to the `build` command in `shipcode.yml`.

## Requirements

- `c++` with C++20 support (GCC or Clang), on Linux or macOS.
- Standard library only. The VM heap is a single byte block you reserve when reading `heap`: headers, fields and strings live inside it, at the addresses the guide specifies. Your auxiliary structures (the parsed program, the marking work list, temporary tables) may use ordinary memory.

## Build and run one scenario

```sh
mkdir -p .shipcode && c++ -std=c++20 -Wall -Wextra -Werror -ffp-contract=off -o .shipcode/app main.cpp
printf 'heap 64\nnew r0 pi\nprint r0\nwalk\n' | ./.shipcode/app
echo "exit=$?"
```

Once the first stage is complete, that scenario prints:

```text
r0 = @0 record 24 [nil, 0]
walk: used=24/64
  @0 record 24 [nil, 0]
  @24 free 40
exit=0
```

Errors go to stderr as `error: line N: message` and exit with code 1.

## Test and submit

- `shipcode test` runs the tests for the current stage and every earlier stage in the cloud.
- `shipcode submit` records the stage once the tests pass.

There is no harness: each test sends the VM program on stdin to the `run` command in `shipcode.yml` and compares exact standard output, the exit code and, for errors, a fragment of stderr.
