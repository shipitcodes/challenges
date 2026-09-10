import { readFile, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import {
  challengeContentSchema,
  challengeFileSchema,
  milestoneContentSchema,
  milestoneFileSchema,
  stageContentSchema,
  stageFileSchema,
  technologiesSchema,
  testSpecSchema,
} from "./schema.mjs";

async function json(path, schema) {
  let value;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(`No se pudo leer ${path}: ${error.message}`);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`${path}:\n${zodMessage(parsed.error)}`);
  }
  return parsed.data;
}

function zodMessage(error) {
  return error.issues
    .map((issue) => `  ${issue.path.join(".") || "archivo"}: ${issue.message}`)
    .join("\n");
}

async function directories(path) {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function jsonFiles(path) {
  return (await readdir(path, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();
}

function assertUnique(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`${label} repetido: ${value}`);
    seen.add(value);
  }
}

async function compileMilestones(root, locales) {
  const milestones = await Promise.all(
    (await directories(root)).map(async (directory) => {
      const path = join(root, directory);
      const metadata = await json(
        join(path, "milestone.json"),
        milestoneFileSchema,
      );
      if (metadata.stableKey !== directory) {
        throw new Error(`${path}: stableKey debe coincidir con la carpeta.`);
      }
      const content = Object.fromEntries(
        await Promise.all(
          locales.map(async (locale) => [
            locale,
            await json(join(path, `${locale}.json`), milestoneContentSchema),
          ]),
        ),
      );
      return { ...metadata, content };
    }),
  );
  assertUnique(
    milestones.map((item) => item.stableKey),
    "stableKey de fase",
  );
  assertUnique(
    milestones.map((item) => item.position),
    "posición de fase",
  );
  return milestones.toSorted((a, b) => a.position - b.position);
}

async function compileStages(root, locales, milestoneKeys) {
  const stages = await Promise.all(
    (await directories(root)).map(async (directory) => {
      const path = join(root, directory);
      const metadata = await json(join(path, "stage.json"), stageFileSchema);
      if (metadata.stableKey !== directory) {
        throw new Error(`${path}: stableKey debe coincidir con la carpeta.`);
      }
      if (!milestoneKeys.has(metadata.milestoneKey)) {
        throw new Error(
          `${path}: la fase ${metadata.milestoneKey} no existe en el proyecto.`,
        );
      }
      const testSpec = await json(join(path, "tests.json"), testSpecSchema);
      assertUnique(
        testSpec.tests.map((test) => test.key),
        `${path}: test key`,
      );
      const testKeys = new Set(testSpec.tests.map((test) => test.key));
      const content = Object.fromEntries(
        await Promise.all(
          locales.map(async (locale) => {
            const localized = await json(
              join(path, "content", `${locale}.json`),
              stageContentSchema,
            );
            const labels = Object.keys(localized.testLabels);
            if (
              labels.length !== testKeys.size ||
              labels.some((key) => !testKeys.has(key))
            ) {
              throw new Error(
                `${path}/content/${locale}.json: testLabels debe contener exactamente las claves de tests.json.`,
              );
            }
            const guide = (
              await readFile(join(path, `guide.${locale}.md`), "utf8")
            ).trim();
            if (!guide)
              throw new Error(`${path}: la guía ${locale} está vacía.`);
            return [locale, { ...localized, guide }];
          }),
        ),
      );
      return { ...metadata, content, revision: { version: 1, testSpec } };
    }),
  );
  assertUnique(
    stages.map((item) => item.stableKey),
    "stableKey de etapa",
  );
  assertUnique(
    stages.map((item) => item.slug),
    "slug de etapa",
  );
  assertUnique(
    stages.map((item) => item.position),
    "posición de etapa",
  );
  return stages.toSorted((a, b) => a.position - b.position);
}

async function compileChallenge(path, technologySlugs) {
  const metadata = await json(
    join(path, "challenge.json"),
    challengeFileSchema,
  );
  if (metadata.slug !== basename(path)) {
    throw new Error(`${path}: slug debe coincidir con la carpeta.`);
  }
  for (const language of metadata.languages) {
    if (!technologySlugs.has(language)) {
      throw new Error(`${path}: la tecnología ${language} no está declarada.`);
    }
  }
  const localeFiles = await jsonFiles(join(path, "content"));
  const locales = localeFiles.map((file) => file.slice(0, -5));
  assertUnique(locales, `${path}: locale`);
  if (!locales.includes(metadata.defaultLocale)) {
    throw new Error(`${path}: falta el locale predeterminado.`);
  }
  const baseContent = Object.fromEntries(
    await Promise.all(
      locales.map(async (locale) => [
        locale,
        await json(
          join(path, "content", `${locale}.json`),
          challengeContentSchema,
        ),
      ]),
    ),
  );
  const milestones = await compileMilestones(join(path, "milestones"), locales);
  if (milestones.length === 0)
    throw new Error(`${path}: falta al menos una fase.`);
  const stages = await compileStages(
    join(path, "stages"),
    locales,
    new Set(milestones.map((item) => item.stableKey)),
  );
  const stagesPerMilestone = new Map(
    milestones.map((milestone) => [milestone.stableKey, 0]),
  );
  for (const stage of stages) {
    stagesPerMilestone.set(
      stage.milestoneKey,
      stagesPerMilestone.get(stage.milestoneKey) + 1,
    );
  }
  for (const milestone of milestones) {
    const actual = stagesPerMilestone.get(milestone.stableKey);
    if (
      (metadata.status === "available" || metadata.status === "beta") &&
      actual !== milestone.stageCount
    ) {
      throw new Error(
        `${path}/milestones/${milestone.stableKey}: declara ${milestone.stageCount} etapa(s), pero tiene ${actual}.`,
      );
    }
  }
  const stageCount = milestones.reduce(
    (total, milestone) => total + milestone.stageCount,
    0,
  );
  if (
    (metadata.status === "available" || metadata.status === "beta") &&
    stages.length !== stageCount
  ) {
    throw new Error(
      `${path}: un proyecto iniciable necesita sus ${stageCount} etapas; se encontraron ${stages.length}.`,
    );
  }
  const content = Object.fromEntries(
    locales.map((locale) => [
      locale,
      {
        ...baseContent[locale],
        milestones: milestones.map((milestone) => ({
          stableKey: milestone.stableKey,
          ...milestone.content[locale],
          stages: milestone.stageCount,
        })),
      },
    ]),
  );
  return {
    ...metadata,
    stageCount,
    content,
    stages:
      metadata.status === "available" || metadata.status === "beta"
        ? stages.map(({ position: ignored, ...stage }) => stage)
        : undefined,
  };
}

export async function compileCatalog(root = process.cwd()) {
  const technologies = await json(
    join(root, "technologies.json"),
    technologiesSchema,
  );
  assertUnique(
    technologies.map((item) => item.slug),
    "slug de tecnología",
  );
  const technologySlugs = new Set(technologies.map((item) => item.slug));
  const challengeRoot = join(root, "challenges");
  const challenges = await Promise.all(
    (await directories(challengeRoot)).map((directory) =>
      compileChallenge(join(challengeRoot, directory), technologySlugs),
    ),
  );
  assertUnique(
    challenges.map((item) => item.slug),
    "slug de proyecto",
  );
  return { formatVersion: 2, technologies, challenges };
}
