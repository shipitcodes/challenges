// Intérprete de Lisp de Shipcode: punto de entrada.
//
// El programa recibe por stdin el código fuente completo (UTF-8). Si la primera
// línea es exactamente `;; mode: tokens` o `;; mode: ast`, vuelca los tokens o
// el árbol leído; en cualquier otro caso evalúa el programa. Las guías de cada
// etapa definen el formato exacto de la salida y de los errores.
//
// Node ejecuta este archivo quitando los tipos: usa solo sintaxis de TypeScript
// que pueda borrarse (sin enum, namespace ni propiedades en parámetros).

/** Error del lector: no se evalúa nada y el proceso termina con código 2. */
export class LispSyntaxError extends Error {
  line: number;
  column: number;

  constructor(line: number, column: number, message: string) {
    super(message);
    this.line = line;
    this.column = column;
  }
}

/** Error del lenguaje durante la evaluación: el proceso termina con código 1. */
export class LispError extends Error {}

class NotImplementedYet extends Error {}

/** Devuelve una línea `línea:columna tipo valor` por cada token. */
function dumpTokens(source: string): string {
  void source;
  throw new NotImplementedYet("implementa el tokenizador (etapa tokenizer)");
}

/** Devuelve el árbol etiquetado de cada forma de nivel superior. */
function dumpAst(source: string): string {
  void source;
  throw new NotImplementedYet("implementa el lector (etapa atoms-and-lists)");
}

/** Lee todo el programa, evalúa cada forma e imprime los valores en stdout. */
function runProgram(source: string): void {
  void source;
  throw new NotImplementedYet("implementa el evaluador (etapa environment)");
}

let source = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) source += chunk;

const firstLine = source.split("\n", 1)[0];
try {
  if (firstLine === ";; mode: tokens") process.stdout.write(dumpTokens(source));
  else if (firstLine === ";; mode: ast") process.stdout.write(dumpAst(source));
  else runProgram(source);
} catch (error) {
  if (error instanceof LispSyntaxError) {
    process.stderr.write(
      `syntax error at ${error.line}:${error.column}: ${error.message}\n`,
    );
    process.exitCode = 2;
  } else if (error instanceof LispError || error instanceof NotImplementedYet) {
    // En la etapa traces-and-library, después de esta línea va la traza.
    process.stderr.write(`error: ${error.message}\n`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
