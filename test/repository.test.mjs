import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileCatalog } from "../scripts/compiler.mjs";
import { packageStarter } from "../scripts/starter-package.mjs";
import { validateStarters } from "../scripts/starters.mjs";

async function temporaryDirectory(name) {
  return mkdtemp(join(tmpdir(), `${name}-`));
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

test("the repository catalog and starters validate", async () => {
  const catalog = await compileCatalog();
  assert.equal(catalog.challenges.length > 0, true);
  assert.equal((await validateStarters("starters", catalog)) >= 70, true);
});

test("starter archives are reproducible", async () => {
  const path = "starters/json-parser/python/1/starter.json";
  const first = await packageStarter(path);
  const second = await packageStarter(path);
  assert.equal(first.sha256, second.sha256);
  assert.deepEqual(first.archive, second.archive);
});

test("starter paths and manifest identities must agree", async (context) => {
  const root = await temporaryDirectory("starter-layout");
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "demo", "python", "2");
  await mkdir(join(directory, "template"), { recursive: true });
  await writeFile(
    join(directory, "template", "shipcode.yml"),
    "run: python3 main.py\n",
  );
  await writeJson(join(directory, "starter.json"), {
    slug: "demo-python",
    challengeSlug: "demo",
    trackSlug: "python",
    version: 1,
    status: "active",
    formatVersion: 1,
    minCliVersion: "0.1.0",
    platforms: [{ os: "linux", architectures: ["x64"] }],
    requirements: [],
    variables: [],
    renderPaths: [],
  });
  const catalog = {
    challenges: [{ slug: "demo", status: "beta", languages: ["python"] }],
  };
  await assert.rejects(
    validateStarters(root, catalog),
    /version debe coincidir con la carpeta/,
  );
});

test("all placeholders must be rendered", async (context) => {
  const root = await temporaryDirectory("starter-placeholder");
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "demo", "python", "1");
  await mkdir(join(directory, "template"), { recursive: true });
  await writeFile(join(directory, "template", "README.md"), "# Demo\n");
  await writeFile(
    join(directory, "template", "shipcode.yml"),
    "run: python3 main.py\n",
  );
  await writeFile(
    join(directory, "template", "main.py"),
    'print("{{project_name}}")\n',
  );
  await writeJson(join(directory, "starter.json"), {
    slug: "demo-python",
    challengeSlug: "demo",
    trackSlug: "python",
    version: 1,
    status: "active",
    formatVersion: 1,
    minCliVersion: "0.1.0",
    platforms: [{ os: "linux", architectures: ["x64"] }],
    requirements: [],
    variables: ["project_name"],
    renderPaths: [],
  });
  const catalog = {
    challenges: [{ slug: "demo", status: "beta", languages: ["python"] }],
  };
  await assert.rejects(
    validateStarters(root, catalog),
    /no aparece en renderPaths/,
  );
});

test("the public challenge template remains internally coherent", async () => {
  const metadata = JSON.parse(
    await readFile("templates/challenge/challenge.json", "utf8"),
  );
  assert.equal(metadata.status, "soon");
  assert.equal(metadata.defaultLocale, "es");
});
