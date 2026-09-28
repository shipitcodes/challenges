function handleLine(line: string): string | undefined {
  void line;
  throw new Error("implementa la capacidad de la etapa actual");
}

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

try {
  for (const line of input.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const response = handleLine(line);
    if (response !== undefined) process.stdout.write(`${response}\n`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`error: ${message}`);
  process.exitCode = 1;
}
