// Punto de entrada del compilador de Mini.
// La primera línea de stdin es el modo (tokens, ast, symbols, types, check,
// bytecode, bytecode -O, run o run -O) y el resto es el código fuente.
import { readFileSync } from "node:fs";

// Lo que produce una ejecución: stdout, stderr y el código de salida.
type Outcome = { stdout: string; stderr: string; code: number };

// Compila (y, en los modos run, ejecuta) `source` según `mode`.
function run(mode: string, source: string): Outcome {
  void source;
  return {
    stdout: "",
    stderr: `error: implementa el modo '${mode}' del compilador\n`,
    code: 1,
  };
}

// latin1 convierte cada byte en un carácter: así las columnas cuentan bytes.
const input = readFileSync(0).toString("latin1");
const newline = input.indexOf("\n");
const mode = newline < 0 ? input : input.slice(0, newline);
const source = newline < 0 ? "" : input.slice(newline + 1);
const outcome = run(mode, source);
process.stdout.write(Buffer.from(outcome.stdout, "latin1"));
process.stderr.write(Buffer.from(outcome.stderr, "latin1"));
process.exitCode = outcome.code;
