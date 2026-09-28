import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileCatalog } from "../scripts/compiler.mjs";
import {
  compileReferenceSolutions,
  referencePublicationPlan,
} from "../scripts/solutions.mjs";

const SENTINEL = "SENTINEL_REFERENCE_SOLUTION_9f3a";

async function temporaryDirectory(name) {
  return mkdtemp(join(tmpdir(), `${name}-`));
}

async function writeJson(path, value) {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeChallenge(root, { languages = ["python"], stages }) {
  const base = join(root, "challenges", "demo");
  await writeJson(join(base, "challenge.json"), {
    slug: "demo",
    category: "languages",
    difficulty: "beginner",
    tags: ["demo"],
    languages,
    estimatedHours: 1,
    status: "beta",
    publishedAt: "2026-09-25",
    defaultLocale: "es",
  });
  for (const stage of stages) {
    const directory = join(base, "stages", stage.stableKey);
    await mkdir(directory, { recursive: true });
    await writeJson(join(directory, "stage.json"), {
      stableKey: stage.stableKey,
      slug: stage.slug,
      position: stage.position,
      milestoneKey: "base",
      optional: false,
    });
    await writeJson(join(directory, "tests.json"), {
      format_version: 1,
      tests: stage.reading
        ? []
        : [
            {
              key: "prints-ready",
              name: "prints ready",
              expect: { stdout_equals: "ready\n", exit_code: 0 },
            },
          ],
    });
  }
  return base;
}

test("the repository reference solutions compile", async () => {
  const document = await compileReferenceSolutions();
  assert.equal(Array.isArray(document.challenges), true);
});

test("a reference tree publishes the stage slug and omits challenges without solutions", async (context) => {
  const root = await temporaryDirectory("reference-solutions");
  context.after(() => rm(root, { recursive: true, force: true }));
  const base = await writeChallenge(root, {
    languages: ["python", "go"],
    stages: [
      { stableKey: "json-values", slug: "01-valores", position: 2 },
      {
        stableKey: "json-foundations",
        slug: "00-fundamentos",
        position: 1,
        reading: true,
      },
    ],
  });
  await mkdir(join(root, "challenges", "other"), { recursive: true });
  const solution = join(base, "solutions", "python", "json-values", "src");
  await mkdir(solution, { recursive: true });
  await writeFile(join(solution, "main.py"), `${SENTINEL}\n`);
  await writeFile(join(solution, "__init__.py"), "");

  const document = await compileReferenceSolutions(root);

  assert.deepEqual(
    document.challenges.map((challenge) => challenge.challengeSlug),
    ["demo"],
  );
  assert.deepEqual(
    document.challenges[0].tracks.map((track) => track.trackSlug),
    ["python", "go"],
  );
  assert.deepEqual(document.challenges[0].tracks[0].stages, [
    {
      stageSlug: "01-valores",
      files: [
        { path: "src/__init__.py", content: "" },
        { path: "src/main.py", content: `${SENTINEL}\n` },
      ],
    },
  ]);
  assert.deepEqual(document.challenges[0].tracks[1].stages, []);

  const plan = referencePublicationPlan(document, {
    repository: "shipitcodes/shipcode-challenges",
    revision: "a".repeat(40),
  });
  assert.deepEqual(
    plan.map((request) => [
      request.action,
      request.trackSlug,
      request.stageSlugs ?? request.stage.stageSlug,
    ]),
    [
      ["upsert", "python", "01-valores"],
      ["retain", "python", ["01-valores"]],
      ["retain", "go", []],
    ],
  );
});

test("the learner catalog does not contain reference solution files", async (context) => {
  const root = await temporaryDirectory("catalog-without-solutions");
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeJson(join(root, "technologies.json"), [
    { slug: "python", name: "Python", kind: "language" },
  ]);
  const base = await writeChallenge(root, {
    stages: [{ stableKey: "json-values", slug: "01-valores", position: 1 }],
  });
  await writeJson(join(base, "content", "es.json"), {
    title: "Demo",
    summary: "Un proyecto.",
    overview: ["Descripción."],
    whatYouBuild: "Un programa.",
    whatYouLearn: ["Sistemas."],
    whyItMatters: "Es útil.",
    prerequisites: ["Programación."],
  });
  await writeJson(join(base, "milestones", "base", "milestone.json"), {
    stableKey: "base",
    position: 1,
    stageCount: 1,
  });
  await writeJson(join(base, "milestones", "base", "es.json"), {
    title: "Base",
    description: "La base.",
  });
  await writeJson(join(base, "stages", "json-values", "content", "es.json"), {
    title: "Valores",
    summary: "Empieza.",
    testLabels: { "prints-ready": "Imprime ready" },
  });
  await writeFile(
    join(base, "stages", "json-values", "guide.es.md"),
    "Construye el primer paso.\n",
  );
  const solution = join(base, "solutions", "python", "json-values");
  await mkdir(solution, { recursive: true });
  await writeFile(join(solution, "main.py"), `${SENTINEL}\n`);

  const catalog = JSON.stringify(await compileCatalog(root));
  const references = await compileReferenceSolutions(root);

  assert.equal(catalog.includes(SENTINEL), false);
  assert.equal(JSON.stringify(references).includes(SENTINEL), true);
});

test("a blocked path, a reading stage, a binary and an unknown stage fail", async (context) => {
  const root = await temporaryDirectory("invalid-solutions");
  context.after(() => rm(root, { recursive: true, force: true }));
  const base = await writeChallenge(root, {
    stages: [
      { stableKey: "json-values", slug: "01-valores", position: 1 },
      {
        stableKey: "json-foundations",
        slug: "00-fundamentos",
        position: 2,
        reading: true,
      },
    ],
  });

  async function place(relativePath, contents) {
    const path = join(base, "solutions", "python", relativePath);
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, contents);
  }

  await place("json-values/.env", "TOKEN=1\n");
  await assert.rejects(compileReferenceSolutions(root), /no está permitida/);
  await rm(join(base, "solutions", "python", "json-values"), {
    recursive: true,
    force: true,
  });

  await place("json-foundations/main.py", "print(1)\n");
  await assert.rejects(compileReferenceSolutions(root), /etapa de lectura/);
  await rm(join(base, "solutions", "python", "json-foundations"), {
    recursive: true,
    force: true,
  });

  await place("json-values/main.py", Buffer.from([0x68, 0x00, 0x69]));
  await assert.rejects(compileReferenceSolutions(root), /UTF-8/);
  await rm(join(base, "solutions", "python", "json-values"), {
    recursive: true,
    force: true,
  });

  await place("missing-stage/main.py", "print(1)\n");
  await assert.rejects(compileReferenceSolutions(root), /no existe la etapa/);
  await rm(join(base, "solutions", "python"), { recursive: true, force: true });

  await mkdir(join(base, "solutions", "ruby", "json-values"), {
    recursive: true,
  });
  await writeFile(
    join(base, "solutions", "ruby", "json-values", "main.rb"),
    "puts 1\n",
  );
  await assert.rejects(
    compileReferenceSolutions(root),
    /no es un lenguaje del proyecto/,
  );
});

test("a symlink and an oversized reference fail", async (context) => {
  const root = await temporaryDirectory("solution-limits");
  context.after(() => rm(root, { recursive: true, force: true }));
  const base = await writeChallenge(root, {
    stages: [{ stableKey: "json-values", slug: "01-valores", position: 1 }],
  });
  const stage = join(base, "solutions", "python", "json-values");
  await mkdir(stage, { recursive: true });
  await writeFile(join(stage, "main.py"), "print(1)\n");
  await symlink(join(stage, "main.py"), join(stage, "link.py"));
  await assert.rejects(compileReferenceSolutions(root), /enlaces simbólicos/);
  await rm(join(stage, "link.py"));

  await writeFile(join(stage, "main.py"), "a".repeat(64 * 1024 + 1));
  await assert.rejects(compileReferenceSolutions(root), /supera/);

  await rm(join(stage, "main.py"));
  for (const name of ["a.py", "b.py", "c.py", "d.py", "e.py"]) {
    await writeFile(join(stage, name), "a".repeat(60 * 1024));
  }
  await assert.rejects(compileReferenceSolutions(root), /supera/);
});
