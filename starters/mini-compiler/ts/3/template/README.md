# {{project_name}}

## Español

Starter de Shipcode para **mini-compiler** con {{track_slug}}. Vas a construir un compilador completo para Mini, un lenguaje pequeño con tipos estáticos, y la máquina virtual que ejecuta su bytecode. La guía de la primera etapa, Tokens, es la referencia completa del lenguaje y del contrato.

### Cómo funciona el programa

- Lee **toda** la entrada estándar. La primera línea es el modo (`tokens`, `ast`, `symbols`, `types`, `check`, `bytecode`, `bytecode -O`, `run` o `run -O`) y el resto es el código fuente en Mini.
- stdout recibe solo el resultado del modo. Los diagnósticos van a stderr.
- Códigos de salida: `0` éxito, `64` modo desconocido, `65` error de compilación, `70` error en tiempo de ejecución.
- No hay arnés: la entrada de cada prueba llega directamente por stdin.

### Punto de entrada

`src/index.ts` lee stdin como bytes (`latin1`, para que cada byte sea un carácter y las columnas cuenten bytes), separa el modo del código y llama a `run(mode, source)`, que devuelve stdout, stderr y el código de salida. Implementa ahí cada etapa. Para dividir el código, importa otros archivos con su extensión: `import { lex } from "./lexer.ts";`.

### Requisitos

- Node.js 22.18 o posterior. Node ejecuta TypeScript quitando los tipos, sin compilar: usa solo sintaxis que se pueda borrar (nada de `enum`, `namespace` ni propiedades declaradas en los parámetros del constructor). No hay dependencias que instalar.
- Linux o macOS con `sh`.

### Probar un escenario

Desde la raíz del proyecto:

```sh
printf 'tokens\nlet x = 1;\n' | node src/index.ts
echo "código de salida: $?"
```

Los números de JavaScript son dobles. Para la aritmética de 32 bits de Mini usa `| 0` después de sumar o restar y `Math.imul` para multiplicar.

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

`src/index.ts` reads stdin as bytes (`latin1`, so each byte is one character and columns count bytes), splits the mode from the code, and calls `run(mode, source)`, which returns stdout, stderr, and the exit code. Implement each stage there. To split the code, import other files with their extension: `import { lex } from "./lexer.ts";`.

### Requirements

- Node.js 22.18 or later. Node runs TypeScript by stripping the types, without compiling: use only erasable syntax (no `enum`, no `namespace`, no properties declared in constructor parameters). There are no dependencies to install.
- Linux or macOS with `sh`.

### Try a scenario

From the project root:

```sh
printf 'tokens\nlet x = 1;\n' | node src/index.ts
echo "exit code: $?"
```

JavaScript numbers are doubles. For Mini's 32-bit arithmetic, apply `| 0` after adding or subtracting and use `Math.imul` to multiply.

### Tests and submission

- `shipcode test` runs the tests of the current stage and of every earlier stage in the cloud.
- `shipcode submit` records the stage once they pass.

At first every test fails: the starter answers any mode with `error: implementa el modo '...' del compilador` and exit code 1. That is expected.
