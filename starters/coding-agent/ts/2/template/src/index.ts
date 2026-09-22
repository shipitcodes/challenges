function solve(input: string): string {
  void input;
  throw new Error("implementa la capacidad de la etapa actual");
}

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

try {
  console.log(solve(input));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`error: ${message}`);
  process.exitCode = 1;
}
