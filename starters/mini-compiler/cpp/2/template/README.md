# {{project_name}}

## Español

Starter de Shipcode para **mini-compiler** con {{track_slug}}. Vas a construir un compilador completo para Mini, un lenguaje pequeño con tipos estáticos, y la máquina virtual que ejecuta su bytecode. La guía de la primera etapa, Tokens, es la referencia completa del lenguaje y del contrato.

### Cómo funciona el programa

- Lee **toda** la entrada estándar. La primera línea es el modo (`tokens`, `ast`, `symbols`, `types`, `check`, `bytecode`, `bytecode -O`, `run` o `run -O`) y el resto es el código fuente en Mini.
- stdout recibe solo el resultado del modo. Los diagnósticos van a stderr.
- Códigos de salida: `0` éxito, `64` modo desconocido, `65` error de compilación, `70` error en tiempo de ejecución.
- No hay arnés: la entrada de cada prueba llega directamente por stdin.

### Punto de entrada

`src/main.cpp` lee stdin, separa el modo del código y llama a `run(mode, source)`, que devuelve stdout, stderr y el código de salida. Implementa ahí cada etapa. El build compila **todos** los archivos `src/*.cpp`, así que puedes dividir el código en varios archivos con sus encabezados `.hpp` en `src/`.

### Requisitos

- Un compilador de C++20 disponible como `c++` (por ejemplo g++ 13 o clang 16). Solo la biblioteca estándar.
- Linux o macOS con `sh`.

### Compilar y probar un escenario

Desde la raíz del proyecto:

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -Wall -Wextra -ffp-contract=off -o .shipcode/app src/*.cpp
printf 'tokens\nlet x = 1;\n' | ./.shipcode/app
echo "código de salida: $?"
```

El desbordamiento de `int32_t` es comportamiento indefinido y con `-O2` puede dar resultados inesperados. Calcula `+`, `-`, `*` y la negación en `uint32_t` y convierte de regreso a `int32_t`.

### Pruebas y envío

- `shipcode test` corre las pruebas de la etapa actual y de todas las anteriores en la nube.
- `shipcode submit` registra la etapa cuando pasan.

Al principio todas las pruebas fallan: el starter responde a cualquier modo con `error: implementa el modo '...' del compilador` y código 1. Es lo esperado.

## English

Shipcode starter for **mini-compiler** with {{track_slug}}. You will build a complete compiler for Mini, a small statically typed language, and the virtual machine that runs its bytecode. The first stage's guide, Tokens, is the complete reference for the language and the contract.

### How the program works

- It reads **all** of standard input. The first line is the mode (`tokens`, `ast`, `symbols`, `types`, `check`, `bytecode`, `bytecode -O`, `run`, or `run -O`) and the rest is Mini source code.
- stdout receives only the mode's result. Diagnostics go to stderr.
- Exit codes: `0` success, `64` unknown mode, `65` compile error, `70` runtime error.
- There is no harness: each test's input arrives directly on stdin.

### Entry point

`src/main.cpp` reads stdin, splits the mode from the code, and calls `run(mode, source)`, which returns stdout, stderr, and the exit code. Implement each stage there. The build compiles **every** `src/*.cpp` file, so you can split the code into several files with their `.hpp` headers in `src/`.

### Requirements

- A C++20 compiler available as `c++` (for example g++ 13 or clang 16). Standard library only.
- Linux or macOS with `sh`.

### Build and try a scenario

From the project root:

```sh
mkdir -p .shipcode && c++ -std=c++20 -O2 -Wall -Wextra -ffp-contract=off -o .shipcode/app src/*.cpp
printf 'tokens\nlet x = 1;\n' | ./.shipcode/app
echo "exit code: $?"
```

`int32_t` overflow is undefined behaviour, and with `-O2` it can give surprising results. Compute `+`, `-`, `*`, and negation in `uint32_t` and convert back to `int32_t`.

### Tests and submission

- `shipcode test` runs the tests of the current stage and of every earlier stage in the cloud.
- `shipcode submit` records the stage once they pass.

At first every test fails: the starter answers any mode with `error: implementa el modo '...' del compilador` and exit code 1. That is expected.
