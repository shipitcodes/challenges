// Buscador vectorial: lee una sesión JSON Lines desde stdin.
// Cada línea no vacía es un comando; cada comando produce su respuesta en stdout
// (una línea, salvo `graph`). Los errores de un comando se responden como
// `error <mensaje>` en stdout y la sesión continúa. La guía de cada etapa define
// los comandos y el formato exacto.

function execute(line: string): string[] {
  // Sugerencia: JSON.parse(line) y despacha según el campo "op".
  void line;
  throw new Error(
    "implementa los comandos de la etapa actual (empieza por upsert, get, delete y stats)",
  );
}

const chunks: string[] = [];
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) chunks.push(chunk);

const output: string[] = [];
let failure: unknown = null;
try {
  for (const line of chunks.join("").split("\n")) {
    if (line.trim() === "") continue;
    output.push(...execute(line));
  }
} catch (error) {
  failure = error;
}
// Escribe lo ya respondido, aun si un fallo inesperado detuvo la sesión.
process.stdout.write(output.map((line) => `${line}\n`).join(""));
if (failure !== null) {
  const message = failure instanceof Error ? failure.message : String(failure);
  console.error(`error: ${message}`);
  process.exitCode = 1;
}
