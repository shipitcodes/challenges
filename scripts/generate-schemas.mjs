import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { format } from "prettier";
import { z } from "zod";
import {
  challengeContentSchema,
  challengeFileSchema,
  milestoneContentSchema,
  milestoneFileSchema,
  readinessSchema,
  stageContentSchema,
  stageFileSchema,
  stageReferencesSchema,
  starterManifestSchema,
  technologiesSchema,
  testSpecSchema,
} from "./schema.mjs";

const schemas = {
  challenge: challengeFileSchema,
  "challenge-content": challengeContentSchema,
  milestone: milestoneFileSchema,
  "milestone-content": milestoneContentSchema,
  stage: stageFileSchema,
  "stage-content": stageContentSchema,
  "stage-references": stageReferencesSchema,
  starter: starterManifestSchema,
  technologies: technologiesSchema,
  tests: testSpecSchema,
  readiness: readinessSchema,
};
const output = new URL("../schemas", import.meta.url).pathname;
const check = process.argv.includes("--check");
await mkdir(output, { recursive: true });

for (const [name, schema] of Object.entries(schemas)) {
  const json = await format(JSON.stringify(z.toJSONSchema(schema)), {
    parser: "json",
  });
  const path = join(output, `${name}.schema.json`);
  if (check) {
    let current;
    try {
      current = await readFile(path, "utf8");
    } catch {
      throw new Error(`${path} no existe; ejecuta pnpm schemas.`);
    }
    if (current !== json) {
      throw new Error(`${path} está desactualizado; ejecuta pnpm schemas.`);
    }
  } else {
    await writeFile(path, json);
  }
}

console.log(
  `✓ ${Object.keys(schemas).length} JSON Schema(s) ${check ? "vigentes" : "generados"}.`,
);
