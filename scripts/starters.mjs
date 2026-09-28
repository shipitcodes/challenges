import { lstat, readFile, readdir, stat } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { starterManifestSchema } from "./schema.mjs";

const MAX_FILES = 200;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const FORBIDDEN_PATHS = new Set([".shipcode/context.json"]);
const PLACEHOLDER_PATTERN = /\{\{([a-z_]+)\}\}/g;

function jsonDocumentLines(content) {
  const body = content.endsWith("\n") ? content.slice(0, -1) : content;
  return body.length === 0 ? 0 : body.split("\n").length;
}

function assertFormattedJson(manifestPath, file, content) {
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`${manifestPath}: ${file} no es JSON válido.`);
  }
  const valueCount = Array.isArray(parsed)
    ? parsed.length
    : parsed !== null && typeof parsed === "object"
      ? Object.keys(parsed).length
      : 0;
  if (valueCount > 0 && jsonDocumentLines(content) < 2) {
    throw new Error(
      `${manifestPath}: ${file} está en una sola línea. Formatea el JSON con indentación.`,
    );
  }
}

function portable(path) {
  return path.split(sep).join("/");
}

async function collect(root, current = root) {
  const entries = await readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = join(current, entry.name);
    const info = await lstat(absolute);
    if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) {
      throw new Error(`Entrada no permitida en el starter: ${absolute}`);
    }
    if (info.isDirectory()) files.push(...(await collect(root, absolute)));
    else files.push(portable(relative(root, absolute)));
  }
  return files.toSorted();
}

export async function manifests(root) {
  const found = [];
  async function visit(path) {
    const entries = await readdir(path, { withFileTypes: true });
    for (const entry of entries) {
      const target = join(path, entry.name);
      if (entry.isDirectory()) await visit(target);
      else if (entry.isFile() && entry.name === "starter.json")
        found.push(target);
    }
  }
  await visit(root);
  return found.toSorted();
}

export async function validateStarters(root, catalog) {
  const paths = await manifests(root);
  const parsedManifests = [];
  const identities = new Set();
  for (const manifestPath of paths) {
    const parsed = starterManifestSchema.safeParse(
      JSON.parse(await readFile(manifestPath, "utf8")),
    );
    if (!parsed.success) {
      throw new Error(`${manifestPath}: ${parsed.error.issues[0]?.message}`);
    }
    parsedManifests.push({ path: manifestPath, manifest: parsed.data });
    const manifestDirectory = dirname(manifestPath);
    const versionDirectory = basename(manifestDirectory);
    const trackDirectory = basename(dirname(manifestDirectory));
    const challengeDirectory = basename(dirname(dirname(manifestDirectory)));
    const expectedRelativePath = portable(
      join(
        challengeDirectory,
        trackDirectory,
        versionDirectory,
        "starter.json",
      ),
    );
    if (portable(relative(root, manifestPath)) !== expectedRelativePath) {
      throw new Error(
        `${manifestPath}: debe estar en starters/<challenge>/<track>/<version>/starter.json.`,
      );
    }
    if (!/^[1-9]\d*$/.test(versionDirectory)) {
      throw new Error(
        `${manifestPath}: la carpeta de versión debe ser positiva.`,
      );
    }
    if (parsed.data.challengeSlug !== challengeDirectory) {
      throw new Error(
        `${manifestPath}: challengeSlug debe coincidir con la carpeta.`,
      );
    }
    if (parsed.data.trackSlug !== trackDirectory) {
      throw new Error(
        `${manifestPath}: trackSlug debe coincidir con la carpeta.`,
      );
    }
    if (parsed.data.version !== Number(versionDirectory)) {
      throw new Error(
        `${manifestPath}: version debe coincidir con la carpeta.`,
      );
    }
    if (parsed.data.slug !== `${challengeDirectory}-${trackDirectory}`) {
      throw new Error(
        `${manifestPath}: slug debe ser ${challengeDirectory}-${trackDirectory}.`,
      );
    }
    const identity = `${parsed.data.slug}@${parsed.data.version}`;
    if (identities.has(identity)) {
      throw new Error(
        `${manifestPath}: identidad de starter repetida ${identity}.`,
      );
    }
    identities.add(identity);
    const templateRoot = join(manifestPath, "..", "template");
    const files = await collect(templateRoot);
    if (files.length === 0 || files.length > MAX_FILES) {
      throw new Error(
        `${manifestPath}: el template tiene una cantidad inválida de archivos.`,
      );
    }
    let total = 0;
    for (const file of files) {
      if (FORBIDDEN_PATHS.has(file)) {
        throw new Error(`${manifestPath}: archivo prohibido ${file}.`);
      }
      const info = await stat(join(templateRoot, file));
      if (info.size > MAX_FILE_BYTES) {
        throw new Error(`${manifestPath}: archivo demasiado grande ${file}.`);
      }
      total += info.size;
    }
    if (total > MAX_TOTAL_BYTES) {
      throw new Error(`${manifestPath}: el starter supera 10 MB.`);
    }
    const fileSet = new Set(files);
    for (const required of ["shipcode.yml", "README.md"]) {
      if (!fileSet.has(required)) {
        throw new Error(`${manifestPath}: falta template/${required}.`);
      }
    }
    const variables = new Set(parsed.data.variables);
    const renderPaths = new Set(parsed.data.renderPaths);
    for (const file of files) {
      const content = await readFile(join(templateRoot, file));
      const asText = content.toString("utf8");
      if (PLACEHOLDER_PATTERN.test(asText) && !renderPaths.has(file)) {
        throw new Error(
          `${manifestPath}: ${file} contiene placeholders pero no aparece en renderPaths.`,
        );
      }
      PLACEHOLDER_PATTERN.lastIndex = 0;
      if (parsed.data.status === "active" && file.endsWith(".json")) {
        assertFormattedJson(manifestPath, file, asText);
      }
    }
    for (const path of parsed.data.renderPaths) {
      if (!fileSet.has(path)) {
        throw new Error(
          `${manifestPath}: renderPaths referencia ${path}, que no existe.`,
        );
      }
      const content = await readFile(join(templateRoot, path), "utf8");
      for (const match of content.matchAll(PLACEHOLDER_PATTERN)) {
        if (!match[1] || !variables.has(match[1])) {
          throw new Error(
            `${manifestPath}: placeholder no declarado en ${path}.`,
          );
        }
      }
    }
  }

  const challenges = new Map(
    catalog.challenges.map((challenge) => [challenge.slug, challenge]),
  );
  const activeTracks = new Set();
  for (const { path, manifest } of parsedManifests) {
    const challenge = challenges.get(manifest.challengeSlug);
    if (!challenge) {
      throw new Error(
        `${path}: el proyecto ${manifest.challengeSlug} no existe.`,
      );
    }
    if (
      manifest.trackSlug !== "custom" &&
      !challenge.languages.includes(manifest.trackSlug)
    ) {
      throw new Error(
        `${path}: el track ${manifest.trackSlug} no está declarado por el proyecto.`,
      );
    }
    if (manifest.status === "active") {
      const key = `${manifest.challengeSlug}/${manifest.trackSlug}`;
      if (activeTracks.has(key)) {
        throw new Error(
          `${path}: existe más de un starter activo para ${key}.`,
        );
      }
      activeTracks.add(key);
    }
  }
  for (const challenge of catalog.challenges) {
    if (challenge.status !== "available" && challenge.status !== "beta") {
      continue;
    }
    for (const track of challenge.languages) {
      if (!activeTracks.has(`${challenge.slug}/${track}`)) {
        throw new Error(
          `${challenge.slug}: falta un starter activo para el track ${track}.`,
        );
      }
    }
  }
  return paths.length;
}
