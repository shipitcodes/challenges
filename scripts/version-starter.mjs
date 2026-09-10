import { cp, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { slugSchema, starterManifestSchema } from "./schema.mjs";

const [challenge, track] = process.argv.slice(2);
if (!challenge || !track) {
  throw new Error("Uso: pnpm version:starter <challenge> <track>");
}
slugSchema.parse(challenge);
slugSchema.parse(track);
const root = join("starters", challenge, track);
const versions = (await readdir(root, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && /^[1-9]\d*$/.test(entry.name))
  .map((entry) => Number(entry.name))
  .toSorted((a, b) => a - b);
if (versions.length === 0) throw new Error(`${root}: no hay una versión base.`);

let active;
for (const version of versions) {
  const path = join(root, String(version), "starter.json");
  const manifest = starterManifestSchema.parse(
    JSON.parse(await readFile(path, "utf8")),
  );
  if (manifest.status === "active") {
    if (active) throw new Error(`${root}: hay más de una versión activa.`);
    active = { version, path, manifest };
  }
}
if (!active) throw new Error(`${root}: no hay una versión activa.`);

const nextVersion = versions.at(-1) + 1;
const nextRoot = join(root, String(nextVersion));
await cp(join(root, String(active.version)), nextRoot, {
  recursive: true,
  errorOnExist: true,
  force: false,
});
const nextManifest = {
  ...active.manifest,
  version: nextVersion,
  status: "active",
};
await writeFile(
  join(nextRoot, "starter.json"),
  `${JSON.stringify(nextManifest, null, 2)}\n`,
);
await writeFile(
  active.path,
  `${JSON.stringify({ ...active.manifest, status: "retired" }, null, 2)}\n`,
);
console.log(
  `✓ ${challenge}/${track}: ${active.version} retirado; ${nextVersion} activo.`,
);
console.log("Edita únicamente la nueva versión y ejecuta sus smoke tests.");
