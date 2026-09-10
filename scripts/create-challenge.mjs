import { cp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { challengeFileSchema, slugSchema } from "./schema.mjs";

const [slug, publishedAt] = process.argv.slice(2);
if (!slug || !publishedAt) {
  throw new Error("Uso: pnpm create:challenge <slug> <YYYY-MM-DD>");
}
slugSchema.parse(slug);
if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) {
  throw new Error("publishedAt debe usar YYYY-MM-DD y estar aprobado.");
}

const target = join("challenges", slug);
await cp("templates/challenge", target, {
  recursive: true,
  errorOnExist: true,
  force: false,
});
const metadataPath = join(target, "challenge.json");
const metadata = JSON.parse(await readFile(metadataPath, "utf8"));
metadata.slug = slug;
metadata.publishedAt = publishedAt;
metadata.status = "soon";
challengeFileSchema.parse(metadata);
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);
console.log(
  `✓ Creado ${target} como soon. Reemplaza todo el contenido de ejemplo.`,
);
