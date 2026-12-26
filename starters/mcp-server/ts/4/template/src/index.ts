import { createInterface } from "node:readline";

function handleLine(line: string): string | undefined {
  void line;
  throw new Error("implementa la capacidad de la etapa actual");
}

// Un cliente MCP real mantiene stdin abierto y espera cada respuesta:
// responde cada línea al llegar, sin esperar al final de la entrada.
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });

try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const response = handleLine(line);
    if (response !== undefined) process.stdout.write(`${response}\n`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`error: ${message}`);
  process.exitCode = 1;
}
