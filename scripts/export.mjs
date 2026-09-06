import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compileCatalog } from "./compiler.mjs";

const output = resolve(process.argv[2] ?? "dist/catalog.json");
const catalog = await compileCatalog();
await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`✓ Catálogo exportado a ${output}.`);
