# {{project_name}}

Starter de Shipcode para **lisp-interpreter** con {{track_slug}}. Construirás un
intérprete de un dialecto de Lisp: lee un programa completo por la entrada
estándar, lo evalúa forma por forma e imprime sus resultados.

## Qué construyes

- Etapas 1 a 3: tokenizador y lector. Se observan con los modos de volcado: si
  la primera línea del programa es exactamente `;; mode: tokens` o
  `;; mode: ast`, el intérprete imprime los tokens o el árbol leído en lugar de
  evaluar.
- Etapas 4 a 11: evaluador con entornos, primitivas, formas especiales,
  lambdas, closures, llamadas de cola, macros, un preludio escrito en Lisp y
  errores con traza.

No hay harness: cada prueba envía su programa directo por stdin y compara
stdout, stderr y el código de salida.

## Punto de entrada

`src/index.ts`. Ya lee stdin como UTF-8, elige el modo según la primera línea y
centraliza la salida de errores:

- `LispSyntaxError(línea, columna, mensaje)` imprime
  `syntax error at L:C: mensaje` en stderr y termina con código 2.
- `LispError(mensaje)` imprime `error: mensaje` en stderr y termina con
  código 1.

Empieza por `dumpTokens`, `dumpAst` y `runProgram`; hoy lanzan un error de
implementación pendiente. Puedes repartir el código en más módulos dentro de
`src/`.

## Requisitos

- Node.js 22.18 o posterior (`node`), que ejecuta TypeScript quitando los tipos. Linux o macOS.
- Solo la biblioteca estándar; no instales dependencias. No uses bibliotecas de
  Lisp, generadores de parsers ni `eval`/`new Function` sobre el programa: el
  lector y el evaluador son el proyecto.

## Ejecutar localmente

No hay paso de compilación; `shipcode.yml` ejecuta `node src/index.ts` desde la
raíz del proyecto.

```sh
printf ';; mode: tokens\n(list 12 "a b") ; fin\n' | node src/index.ts
```

Al terminar la etapa 1 la salida es:

```text
2:1 open (
2:2 symbol list
2:7 integer 12
2:10 string "a b"
2:15 close )
```

Para un programa guardado en un archivo y su código de salida:

```sh
node src/index.ts < programa.lisp; echo "exit=$?"
```

El campo `stdin` de cada prueba es exactamente el texto que recibe tu
programa: cópialo a un archivo (respetando los saltos de línea) y redirígelo
igual que arriba.

## Pruebas y entrega

- `shipcode test` sube el proyecto y ejecuta, en una sandbox Linux en la nube,
  las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra la etapa cuando sus pruebas pasan.

## Falla inicial esperada

Sin implementar, cada caso termina con `error: implementa …` en stderr, stdout
vacío y código 1. Es intencional: cada etapa reemplaza una parte de esa falla.

## Consejos

- Reserva stdout para la salida del programa; escribe diagnósticos en stderr.
- Termina con `process.exitCode = n` en lugar de `process.exit(n)`, para que
  la salida pendiente se escriba completa.
- Las columnas cuentan puntos de código Unicode. Las cadenas de JavaScript se
  indexan en unidades UTF-16: recorre el texto con `for...of` o `Array.from`.
- Los enteros del lenguaje caben en `Number` mientras estén en
  ±(2^53 − 1); `Number.isSafeInteger` te dice cuándo un resultado se salió.
- Node no revisa tipos al ejecutar: usa solo sintaxis que pueda borrarse (sin
  `enum`, `namespace` ni propiedades declaradas en parámetros del
  constructor). Si quieres revisar tipos, usa `tsc` por tu cuenta; no es
  necesario para las pruebas.

---

## English

Shipcode starter for **lisp-interpreter** in {{track_slug}}. You will build an
interpreter for a Lisp dialect: it reads a whole program from standard input,
evaluates it form by form, and prints the results.

### What you build

- Stages 1 to 3: tokenizer and reader. They are observed through dump modes:
  when the program's first line is exactly `;; mode: tokens` or
  `;; mode: ast`, the interpreter prints the tokens or the tree it read instead
  of evaluating.
- Stages 4 to 11: an evaluator with environments, primitives, special forms,
  lambdas, closures, tail calls, macros, a prelude written in Lisp, and errors
  with a trace.

There is no harness: every test sends its program straight to stdin and
compares stdout, stderr, and the exit code.

### Entry point

`src/index.ts`. It already reads stdin as UTF-8, picks the mode from the first
line, and centralizes error output:

- `LispSyntaxError(line, column, message)` prints
  `syntax error at L:C: message` on stderr and exits with code 2.
- `LispError(message)` prints `error: message` on stderr and exits with code 1.

Start with `dumpTokens`, `dumpAst`, and `runProgram`; today they throw a
not-implemented error. Feel free to split the code into more modules under
`src/`.

### Prerequisites

- Node.js 22.18 or later (`node`), which runs TypeScript by stripping types. Linux or macOS.
- Standard library only; do not install dependencies. Do not use Lisp
  libraries, parser generators, or `eval`/`new Function` on the program: the
  reader and the evaluator are the project.

### Run locally

There is no build step; `shipcode.yml` runs `node src/index.ts` from the project
root.

```sh
printf ';; mode: tokens\n(list 12 "a b") ; fin\n' | node src/index.ts
```

Once stage 1 is done, the output is:

```text
2:1 open (
2:2 symbol list
2:7 integer 12
2:10 string "a b"
2:15 close )
```

For a program saved in a file, plus its exit code:

```sh
node src/index.ts < program.lisp; echo "exit=$?"
```

Each test's `stdin` field is exactly the text your program receives: copy it
into a file (keeping its line breaks) and redirect it as above.

### Tests and submission

- `shipcode test` uploads the project and runs, in a Linux cloud sandbox, the
  tests of the current stage and of every earlier stage.
- `shipcode submit` records the stage once its tests pass.

### Expected initial failure

Unimplemented, every case ends with `error: implementa …` on stderr, empty
stdout, and exit code 1. That is intentional: each stage replaces part of that
failure.

### Tips

- Keep stdout for the program's output; write diagnostics to stderr.
- Finish with `process.exitCode = n` instead of `process.exit(n)` so pending
  output is fully written.
- Columns count Unicode code points. JavaScript strings index UTF-16 code
  units: walk the text with `for...of` or `Array.from`.
- Language integers fit in `Number` while they stay within ±(2^53 − 1);
  `Number.isSafeInteger` tells you when a result left that range.
- Node does not type-check when it runs: use only erasable syntax (no
  `enum`, `namespace`, or constructor parameter properties). If you want type
  checking, run `tsc` on your own; the tests do not need it.
