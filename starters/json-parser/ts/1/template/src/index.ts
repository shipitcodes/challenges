function parseJson(source: string): string {
  void source;
  throw new Error("implementa parseJson");
}

let source = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) source += chunk;

try {
  console.log(parseJson(source));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`error: ${message}`);
  process.exitCode = 1;
}
