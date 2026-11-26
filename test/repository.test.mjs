import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { assertStageReferences, compileCatalog } from "../scripts/compiler.mjs";
import {
  isUnpublishedRetiredStarter,
  packageStarter,
  selectStarterPackagesForPublication,
} from "../scripts/starter-package.mjs";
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
  for (const challenge of catalog.challenges) {
    assert.equal(new Set(challenge.tags).size, challenge.tags.length);
    for (const [locale, content] of Object.entries(challenge.content)) {
      if (locale === "en") {
        assert.match(
          content.title,
          /^(Build your own |Build .* from scratch$)/,
        );
        assert.match(content.summary, /^Build .* from scratch\./);
      } else if (locale === "es") {
        assert.match(
          content.title,
          /^Construye (tu propio |tu propia |tus propias )/,
        );
        assert.match(content.summary, /^Construye .* desde cero\./);
      }
      assert.doesNotMatch(
        `${content.title} ${content.summary}`,
        /[$€]|\b(?:USD|MXN)\b/,
      );
    }
  }
});

test("starter archives are reproducible", async () => {
  const path = "starters/json-parser/python/1/starter.json";
  const first = await packageStarter(path);
  const second = await packageStarter(path);
  assert.equal(first.sha256, second.sha256);
  assert.deepEqual(first.archive, second.archive);
});

test("publication excludes starters for projects that cannot be started", () => {
  const packages = ["available", "beta", "soon"].map((challengeSlug) => ({
    manifest: { challengeSlug },
  }));
  const catalog = {
    challenges: [
      { slug: "available", status: "available" },
      { slug: "beta", status: "beta" },
      { slug: "soon", status: "soon" },
    ],
  };

  assert.deepEqual(
    selectStarterPackagesForPublication(packages, catalog).map(
      ({ manifest }) => manifest.challengeSlug,
    ),
    ["available", "beta"],
  );
});

test("publication skips only retired starters production never received", () => {
  const retired = { status: "retired" };
  const notFound = JSON.stringify({ error: "starter_not_found" });

  assert.equal(isUnpublishedRetiredStarter(retired, 404, notFound), true);
  assert.equal(
    isUnpublishedRetiredStarter({ status: "active" }, 404, notFound),
    false,
  );
  assert.equal(isUnpublishedRetiredStarter(retired, 500, notFound), false);
  assert.equal(
    isUnpublishedRetiredStarter(
      retired,
      404,
      JSON.stringify({ error: "release_not_found" }),
    ),
    false,
  );
  assert.equal(isUnpublishedRetiredStarter(retired, 404, "Not Found"), false);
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

test("active starter JSON cannot be minified", async (context) => {
  const root = await temporaryDirectory("starter-json-format");
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "demo", "ts", "1");
  await mkdir(join(directory, "template"), { recursive: true });
  await writeFile(join(directory, "template", "README.md"), "# Demo\n");
  await writeFile(
    join(directory, "template", "shipcode.yml"),
    "run: node src/index.ts\n",
  );
  await writeFile(
    join(directory, "template", "package.json"),
    '{"private":true}\n',
  );
  await writeJson(join(directory, "starter.json"), {
    slug: "demo-ts",
    challengeSlug: "demo",
    trackSlug: "ts",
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
    challenges: [{ slug: "demo", status: "beta", languages: ["ts"] }],
  };
  await assert.rejects(
    validateStarters(root, catalog),
    /package\.json está en una sola línea/,
  );
});

test("retired starters may keep historical minified JSON", async (context) => {
  const root = await temporaryDirectory("starter-json-retired");
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "demo", "ts", "1");
  await mkdir(join(directory, "template"), { recursive: true });
  await writeFile(join(directory, "template", "README.md"), "# Demo\n");
  await writeFile(
    join(directory, "template", "shipcode.yml"),
    "run: node src/index.ts\n",
  );
  await writeFile(
    join(directory, "template", "package.json"),
    '{"private":true}\n',
  );
  await writeJson(join(directory, "starter.json"), {
    slug: "demo-ts",
    challengeSlug: "demo",
    trackSlug: "ts",
    version: 1,
    status: "retired",
    formatVersion: 1,
    minCliVersion: "0.1.0",
    platforms: [{ os: "linux", architectures: ["x64"] }],
    requirements: [],
    variables: [],
    renderPaths: [],
  });
  const catalog = {
    challenges: [{ slug: "demo", status: "soon", languages: ["ts"] }],
  };
  assert.equal(await validateStarters(root, catalog), 1);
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

test("stage references require a url for every cited key", () => {
  assert.throws(
    () =>
      assertStageReferences("stages/values", ["python", "go"], {}, [
        'Usa [json](ref:json-parse "decodifica").',
      ]),
    /ref:json-parse/,
  );
});

test("a reference without default must cover every project language", () => {
  assert.throws(
    () =>
      assertStageReferences(
        "stages/values",
        ["python", "go"],
        {
          "json-parse": {
            python: "https://docs.python.org/3/library/json.html",
          },
        },
        ["Usa [json](ref:json-parse)."],
      ),
    /le falta go/,
  );
  assert.doesNotThrow(() =>
    assertStageReferences(
      "stages/values",
      ["python", "go"],
      {
        "json-parse": {
          default: "https://www.json.org/json-en.html",
          python: "https://docs.python.org/3/library/json.html",
        },
      },
      ["Usa [json](ref:json-parse)."],
    ),
  );
});

test("the public challenge template remains internally coherent", async () => {
  const metadata = JSON.parse(
    await readFile("templates/challenge/challenge.json", "utf8"),
  );
  assert.equal(metadata.status, "soon");
  assert.equal(metadata.defaultLocale, "es");
});
