// Trazador de rayos: lee una escena línea por línea desde stdin.
// Esta plantilla solo resuelve la entrada y salida; cada comando está por
// implementar. Consulta la guía de la etapa para el formato exacto.

/** Error de la escena: se imprime como "error: line N: <mensaje>". */
class ScriptError extends Error {}

/**
 * Ejecuta un comando. Añade a `out` las líneas que deban imprimirse; se
 * escriben en stdout solo si toda la entrada es válida.
 */
function execute(command: string, args: string[], out: string[]): void {
  void args;
  void out;
  throw new ScriptError(`implementa el comando '${command}'`);
}

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

const out: string[] = [];
const lines = input.split("\n");
if (lines.at(-1) === "") lines.pop();
let failed = false;
for (const [index, raw] of lines.entries()) {
  const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
  const tokens = line.split(/[ \t]+/).filter((token) => token !== "");
  if (tokens.length === 0 || tokens[0].startsWith("#")) continue;
  try {
    execute(tokens[0], tokens.slice(1), out);
  } catch (error) {
    if (!(error instanceof ScriptError)) throw error;
    process.stderr.write(`error: line ${index + 1}: ${error.message}\n`);
    process.exitCode = 1;
    failed = true;
    break;
  }
}
if (!failed) process.stdout.write(out.map((line) => `${line}\n`).join(""));
