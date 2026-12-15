import { access, readFile, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { compileStageMedia } from "./guide-media.mjs";
import { assertGuideMath } from "./guide-math.mjs";
import {
  challengeContentSchema,
  challengeFileSchema,
  milestoneContentSchema,
  milestoneFileSchema,
  readinessSchema,
  stageContentSchema,
  stageFileSchema,
  stageReferencesSchema,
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

async function assertTranslations(path, locales, pattern) {
  const files = (await readdir(path)).flatMap((file) => {
    const match = file.match(pattern);
    return match ? [match[1]] : [];
  });
  const missing = locales.filter((locale) => !files.includes(locale));
  const extra = files.filter((locale) => !locales.includes(locale));
  if (missing.length || extra.length) {
    throw new Error(
      `${path}: se esperaban traducciones para ${locales.join(", ")} y se encontraron ${files.join(", ") || "ninguna"}.`,
    );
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
      await assertTranslations(
        path,
        locales,
        /^(?!milestone\.json$)(.+)\.json$/,
      );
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

const GUIDE_REFERENCE = /ref:([a-z0-9]+(?:-[a-z0-9]+)*)/g;

function guideReferenceKeys(guide) {
  return [...guide.matchAll(GUIDE_REFERENCE)].map((match) => match[1]);
}

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Cada `ref:` de las guías apunta a una URL http(s). Sin `default`, todos los
 * lenguajes del reto tienen la suya.
 */
export function assertStageReferences(path, languages, references, guides) {
  const cited = new Set(guides.flatMap((guide) => guideReferenceKeys(guide)));
  for (const key of cited) {
    if (!references[key]) {
      throw new Error(
        `${path}: la guía cita ref:${key} y no está en references.json.`,
      );
    }
  }
  for (const [key, urls] of Object.entries(references)) {
    const tracks = Object.keys(urls);
    for (const track of tracks) {
      if (track !== "default" && !languages.includes(track)) {
        throw new Error(
          `${path}: references.json → ${key}.${track} no es un lenguaje del proyecto.`,
        );
      }
    }
    if (!urls.default) {
      const missing = languages.filter((language) => !urls[language]);
      if (missing.length > 0) {
        throw new Error(
          `${path}: references.json → ${key} no tiene default y le falta ${missing.join(", ")}.`,
        );
      }
    }
  }
}

async function compileStages(root, locales, milestoneKeys, languages) {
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
      const { revisionVersion, ...publicMetadata } = metadata;
      for (let version = 1; version < revisionVersion; version++) {
        await json(join(path, "revisions", `${version}.json`), testSpecSchema);
      }
      assertUnique(
        testSpec.tests.map((test) => test.key),
        `${path}: test key`,
      );
      await assertTranslations(join(path, "content"), locales, /^(.+)\.json$/);
      await assertTranslations(path, locales, /^guide\.(.+)\.md$/);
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
      const sections = locales.map((locale) => {
        const tree = assertGuideMath(
          content[locale].guide,
          join(path, `guide.${locale}.md`),
        );
        return tree.children.filter(
          (node) => node.type === "heading" && node.depth === 2,
        ).length;
      });
      if (new Set(sections).size > 1) {
        const counts = locales.map((locale, i) => `${locale}: ${sections[i]}`);
        throw new Error(
          `${path}: las guías deben tener el mismo número de secciones (${counts.join(", ")}).`,
        );
      }
      const referencesPath = join(path, "references.json");
      const references = (await fileExists(referencesPath))
        ? await json(referencesPath, stageReferencesSchema)
        : {};
      assertStageReferences(
        path,
        languages,
        references,
        Object.values(content).map((item) => item.guide),
      );
      const assets = await compileStageMedia(
        path,
        Object.entries(content).map(([locale, item]) => ({
          locale,
          guide: item.guide,
        })),
      );
      return {
        ...publicMetadata,
        references,
        ...(Object.keys(assets).length > 0 ? { assets } : {}),
        content,
        revision: { version: revisionVersion, testSpec },
      };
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
  const readinessPath = join(path, "readiness.json");
  const readiness = (await fileExists(readinessPath))
    ? await json(readinessPath, readinessSchema)
    : { blockers: [] };
  assertUnique(
    readiness.blockers.map((item) => item.key),
    `${path}: readiness key`,
  );
  if (metadata.status !== "soon" && readiness.blockers.length > 0) {
    throw new Error(
      `${path}: tiene bloqueos de preparación abiertos: ${readiness.blockers.map((item) => item.key).join(", ")}.`,
    );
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
  const reference = baseContent[metadata.defaultLocale];
  for (const [locale, translation] of Object.entries(baseContent)) {
    for (const field of ["overview", "whatYouLearn", "prerequisites"]) {
      if (translation[field].length !== reference[field].length) {
        throw new Error(
          `${path}/content/${locale}.json: ${field} tiene ${translation[field].length} elementos y se esperaban ${reference[field].length} como en ${metadata.defaultLocale}.json.`,
        );
      }
    }
  }
  const milestones = await compileMilestones(join(path, "milestones"), locales);
  if (milestones.length === 0)
    throw new Error(`${path}: falta al menos una fase.`);
  const stages = await compileStages(
    join(path, "stages"),
    locales,
    new Set(milestones.map((item) => item.stableKey)),
    metadata.languages,
  );
  const stagesPerMilestone = new Map(
    milestones.map((milestone) => [milestone.stableKey, 0]),
  );
  if (metadata.status !== "soon") {
    for (const stage of stages) {
      for (const test of stage.revision.testSpec.tests) {
        let output;
        try {
          output = JSON.parse(test.expect.stdout_equals ?? "");
        } catch {
          continue;
        }
        if (
          output &&
          typeof output === "object" &&
          !Array.isArray(output) &&
          output.status === "ok" &&
          typeof output.capability === "string" &&
          Object.keys(output).length === 2
        ) {
          throw new Error(
            `${path}/stages/${stage.stableKey}: una confirmación capability/status no evalúa funcionalidad.`,
          );
        }
      }
    }
  }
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
