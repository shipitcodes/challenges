import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileCatalog } from "../scripts/compiler.mjs";

test("las traducciones comparten el mismo contenido por proyecto", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "parity-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "challenges/git");
  await cp("technologies.json", join(root, "technologies.json"));
  await cp("challenges/git", project, { recursive: true });
  const file = join(project, "content/en.json");
  const original = await readFile(file, "utf8");
  for (const field of ["overview", "whatYouLearn", "prerequisites"]) {
    const translation = JSON.parse(original);
    translation[field].push("Extra");
    await writeFile(file, JSON.stringify(translation));
    await assert.rejects(compileCatalog(root), new RegExp(field));
  }
  await writeFile(file, original);
  for (const path of [
    "milestones/phase-01/fr.json",
    "stages/cat-file/content/fr.json",
    "stages/cat-file/guide.fr.md",
  ]) {
    await writeFile(join(project, path), "extra");
    await assert.rejects(compileCatalog(root), /traducciones.*fr/);
    await rm(join(project, path));
  }
  const guide = join(project, "stages/cat-file/guide.en.md");
  const text = await readFile(guide, "utf8");
  await writeFile(guide, text + "\n~~~md\n## Example\n~~~\n");
  await compileCatalog(root);
  await writeFile(guide, text + "\n## Extra\n");
  await assert.rejects(compileCatalog(root), /cat-file.*secciones/);
  await rm(guide);
  await assert.rejects(compileCatalog(root), /cat-file.*traducciones.*en/);
});
