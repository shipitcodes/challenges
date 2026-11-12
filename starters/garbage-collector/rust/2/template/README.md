# {{project_name}}

Plantilla de Shipcode para **{{challenge_slug}}** con {{track_slug}}.

## Qué construyes

Un gestor de memoria para una máquina virtual de juguete: un heap propio (un solo arreglo de bytes), un asignador de primer ajuste, objetos con cabecera y mapa de punteros, raíces en registros y pila, marcado y barrido, lista de libres, recolección automática con métricas, recolección generacional con barrera de escritura y compactación.

Tu programa lee por la entrada estándar un programa de la VM, una instrucción por línea, y escribe en la salida estándar lo que piden sus instrucciones de inspección (`print`, `walk`, `peek`, `roots`, `gc`...). Las guías de cada etapa definen la sintaxis y el formato exacto.

## Punto de entrada

`src/main.rs`. Por ahora lee la entrada y termina con `error: implementa el gestor de memoria ...` en stderr y código 1. Ese fallo es intencional: las pruebas fallan hasta que implementes la primera etapa. Puedes crear módulos en `src/` y declararlos con `mod`; `rustc` los encuentra sin cambiar `shipcode.yml`. No hay crates externos.

## Requisitos

- `rustc` (edición 2021; no se usa Cargo), en Linux o macOS.
- Solo la biblioteca estándar. El heap de la VM es un único bloque de bytes que reservas al leer `heap`: cabeceras, campos y cadenas viven dentro de él, en las direcciones que indica la guía. Tus estructuras auxiliares (el programa analizado, la lista de trabajo del marcado, tablas temporales) pueden usar memoria normal.

## Compilar y ejecutar un escenario

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs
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

`src/main.rs`. For now it reads the input and exits with `error: implementa el gestor de memoria ...` on stderr and exit code 1. That failure is intentional: tests fail until you implement the first stage. You can add modules under `src/` and declare them with `mod`; `rustc` finds them without changing `shipcode.yml`. There are no external crates.

## Requirements

- `rustc` (edition 2021; Cargo is not used), on Linux or macOS.
- Standard library only. The VM heap is a single byte block you reserve when reading `heap`: headers, fields and strings live inside it, at the addresses the guide specifies. Your auxiliary structures (the parsed program, the marking work list, temporary tables) may use ordinary memory.

## Build and run one scenario

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs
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
