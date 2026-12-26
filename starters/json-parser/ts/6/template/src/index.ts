// Parser de JSON: lee un documento por stdin y escribe su forma canónica en stdout.

/** Documento inválido. main lo imprime como `error: <mensaje>` y sale con código 1. */
class JsonError extends Error {}

/** Convierte el texto JSON en tus propias estructuras de datos. */
function parse(source: string): unknown {
  void source;
  throw new JsonError("implementa parse");
}

/** Escribe un valor ya parseado en la forma canónica del proyecto. */
function canonical(value: unknown): string {
  void value;
  throw new JsonError("implementa canonical");
}

// Se usa exitCode en lugar de process.exit() para no cortar la salida pendiente.
function fail(message: string): void {
  process.stderr.write(`error: ${message}\n`);
  process.exitCode = 1;
}

function main(data: Buffer): void {
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      data,
    );
  } catch {
    fail("input is not valid UTF-8");
    return;
  }
  let output: string;
  try {
    output = canonical(parse(source));
  } catch (error) {
    if (!(error instanceof JsonError)) throw error;
    fail(error.message);
    return;
  }
  process.stdout.write(`${output}\n`);
}

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
main(Buffer.concat(chunks));
