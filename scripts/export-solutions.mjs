import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { compileReferenceSolutions } from "./solutions.mjs";

const destination = process.argv[2] ?? "dist/solutions.json";
const document = await compileReferenceSolutions();
await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, `${JSON.stringify(document, null, 2)}\n`);
console.log(
  `✓ ${document.challenges.length} proyecto(s) con solución de referencia en ${destination}.`,
);
