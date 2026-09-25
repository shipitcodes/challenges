import { lstat, readFile, readdir } from "node:fs/promises";
import { relative, join, sep } from "node:path";
import {
  challengeFileSchema,
  stageFileSchema,
  testSpecSchema,
} from "./schema.mjs";

/**
 * Límites y rutas bloqueadas. Tienen que coincidir con
 * `modules/solutions/limits.ts` de la aplicación: una referencia que no quepa
 * se rechaza aquí, no se recorta al publicar.
 */
const MAX_SOLUTION_FILES = 200;
const MAX_SOLUTION_FILE_BYTES = 64 * 1024;
const MAX_SOLUTION_BYTES = 256 * 1024;
export const MAX_SOLUTION_REQUEST_BYTES = 3 * 1024 * 1024;

const BLOCKED_SEGMENTS = new Set([
  ".git",
  ".shipcode",
  ".env",
  ".env.local",
  ".env.production",
  "node_modules",
  "target",
  "dist",
  "build",
  ".next",
]);

function zodMessage(error) {
  return error.issues
    .map((issue) => `  ${issue.path.join(".") || "archivo"}: ${issue.message}`)
    .join("\n");
}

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

function assertUnique(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`${label} repetido: ${value}`);
    seen.add(value);
  }
}

async function describe(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function normalizeSolutionPath(path) {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//, "");
  if (!normalized || normalized.startsWith("/")) return null;
  const parts = normalized.split("/");
  if (
    parts.some(
      (part) =>
        part === "" ||
        part === "." ||
        part === ".." ||
        part.startsWith(".env.") ||
        BLOCKED_SEGMENTS.has(part),
    )
  ) {
    return null;
  }
  return normalized;
}

function assertAllowedPath(label, path) {
  const normalized = normalizeSolutionPath(path);
  if (!normalized) {
    throw new Error(`${label}: la ruta no está permitida en una solución.`);
  }
  return normalized;
}

function isBinary(buffer) {
  if (buffer.includes(0)) return true;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return false;
  } catch {
    return true;
  }
}

function assertWithinCaps(label, files) {
  if (files.length > MAX_SOLUTION_FILES) {
    throw new Error(
      `${label}: hay ${files.length} archivos; el máximo es ${MAX_SOLUTION_FILES}.`,
    );
  }
  let total = 0;
  for (const file of files) {
    const contentBytes = Buffer.byteLength(file.content);
    const pathBytes = Buffer.byteLength(file.path);
    if (contentBytes > MAX_SOLUTION_FILE_BYTES) {
      throw new Error(
        `${label}/${file.path}: supera ${MAX_SOLUTION_FILE_BYTES} bytes.`,
      );
    }
    total += contentBytes + pathBytes;
    if (total > MAX_SOLUTION_BYTES) {
      throw new Error(`${label}: supera ${MAX_SOLUTION_BYTES} bytes.`);
    }
  }
}

async function listEntries(path) {
  const info = await describe(path);
  if (!info) return null;
  if (info.isSymbolicLink()) {
    throw new Error(
      `${path}: los enlaces simbólicos no entran en la solución.`,
    );
  }
  if (!info.isDirectory()) {
    throw new Error(`${path}: se esperaba una carpeta.`);
  }
  return (await readdir(path, { withFileTypes: true })).toSorted(
    (left, right) => left.name.localeCompare(right.name),
  );
}

async function stageIndex(stagesRoot) {
  const entries = await listEntries(stagesRoot);
  const stages = new Map();
  if (!entries) return stages;
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    const path = join(stagesRoot, entry.name);
    const metadata = await json(join(path, "stage.json"), stageFileSchema);
    if (metadata.stableKey !== entry.name) {
      throw new Error(`${path}: stableKey debe coincidir con la carpeta.`);
    }
    const tests = await json(join(path, "tests.json"), testSpecSchema);
    stages.set(metadata.stableKey, {
      slug: metadata.slug,
      position: metadata.position,
      reading: tests.tests.length === 0,
    });
  }
  assertUnique(
    [...stages.values()].map((stage) => stage.slug),
    `${stagesRoot}: slug de etapa`,
  );
  return stages;
}

async function collectFiles(root) {
  const files = [];
  const seen = new Set();

  async function walk(directory) {
    const entries = await listEntries(directory);
    if (!entries) {
      throw new Error(`${directory}: se esperaba una carpeta.`);
    }
    for (const entry of entries) {
      const full = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(
          `${full}: los enlaces simbólicos no entran en la solución.`,
        );
      }
      const path = assertAllowedPath(
        full,
        relative(root, full).split(sep).join("/"),
      );
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.isFile()) {
        throw new Error(`${full}: no es un archivo regular.`);
      }
      if (seen.has(path)) {
        throw new Error(`${full}: la ruta está repetida.`);
      }
      seen.add(path);
      const buffer = await readFile(full);
      if (isBinary(buffer)) {
        throw new Error(`${full}: la solución solo admite texto UTF-8.`);
      }
      files.push({ path, content: buffer.toString("utf8") });
    }
  }

  await walk(root);
  files.sort((left, right) => left.path.localeCompare(right.path));
  return files;
}

async function compileTrack(trackPath, stages) {
  const entries = await listEntries(trackPath);
  if (!entries) return [];
  const compiled = [];
  for (const entry of entries) {
    const path = join(trackPath, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(
        `${path}: los enlaces simbólicos no entran en la solución.`,
      );
    }
    if (!entry.isDirectory()) {
      throw new Error(`${path}: cada etapa va en su propia carpeta.`);
    }
    const stage = stages.get(entry.name);
    if (!stage) {
      throw new Error(`${path}: no existe la etapa ${entry.name}.`);
    }
    if (stage.reading) {
      throw new Error(`${path}: una etapa de lectura no tiene solución.`);
    }
    const files = await collectFiles(path);
    if (files.length === 0) {
      throw new Error(`${path}: la etapa no tiene archivos.`);
    }
    assertWithinCaps(path, files);
    compiled.push({
      position: stage.position,
      stageSlug: stage.slug,
      files,
    });
  }
  return compiled
    .toSorted((left, right) => left.position - right.position)
    .map(({ stageSlug, files }) => ({ stageSlug, files }));
}

/**
 * Solución de referencia por track. Un reto sin `solutions/` no aparece: publicar
 * no borra lo que ya está en Postgres. Si la carpeta existe, el documento es el
 * conjunto completo de ese reto y cada lenguaje declarado entra, aunque no tenga
 * etapas.
 */
export async function compileReferenceSolutions(root = process.cwd()) {
  const challengeRoot = join(root, "challenges");
  const challengeInfo = await describe(challengeRoot);
  if (!challengeInfo?.isDirectory()) return { challenges: [] };

  const challenges = [];
  const challengeEntries = await listEntries(challengeRoot);
  for (const entry of challengeEntries ?? []) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    const path = join(challengeRoot, entry.name);
    const solutionsPath = join(path, "solutions");
    const solutionsInfo = await describe(solutionsPath);
    if (!solutionsInfo) continue;
    if (solutionsInfo.isSymbolicLink()) {
      throw new Error(
        `${solutionsPath}: los enlaces simbólicos no entran en la solución.`,
      );
    }
    if (!solutionsInfo.isDirectory()) {
      throw new Error(`${solutionsPath}: se esperaba una carpeta.`);
    }

    const metadata = await json(
      join(path, "challenge.json"),
      challengeFileSchema,
    );
    if (metadata.slug !== entry.name) {
      throw new Error(`${path}: slug debe coincidir con la carpeta.`);
    }
    assertUnique(metadata.languages, `${path}: lenguaje`);
    const stages = await stageIndex(join(path, "stages"));
    const solutionEntries = await listEntries(solutionsPath);
    for (const solutionEntry of solutionEntries ?? []) {
      const trackPath = join(solutionsPath, solutionEntry.name);
      if (solutionEntry.isSymbolicLink()) {
        throw new Error(
          `${trackPath}: los enlaces simbólicos no entran en la solución.`,
        );
      }
      if (!solutionEntry.isDirectory()) {
        throw new Error(`${trackPath}: cada lenguaje va en su propia carpeta.`);
      }
      if (!metadata.languages.includes(solutionEntry.name)) {
        throw new Error(
          `${trackPath}: ${solutionEntry.name} no es un lenguaje del proyecto.`,
        );
      }
    }

    const tracks = [];
    for (const language of metadata.languages) {
      tracks.push({
        trackSlug: language,
        stages: await compileTrack(join(solutionsPath, language), stages),
      });
    }
    challenges.push({ challengeSlug: metadata.slug, tracks });
  }

  return { challenges };
}

/** Un upsert por etapa y, al final de cada track, la lista de slugs que se conservan. */
export function referencePublicationPlan(document, { repository, revision }) {
  const requests = [];
  for (const challenge of document.challenges) {
    for (const track of challenge.tracks) {
      for (const stage of track.stages) {
        requests.push({
          action: "upsert",
          repository,
          revision,
          challengeSlug: challenge.challengeSlug,
          trackSlug: track.trackSlug,
          stage,
        });
      }
      requests.push({
        action: "retain",
        repository,
        revision,
        challengeSlug: challenge.challengeSlug,
        trackSlug: track.trackSlug,
        stageSlugs: track.stages.map((stage) => stage.stageSlug),
      });
    }
  }
  return requests;
}
