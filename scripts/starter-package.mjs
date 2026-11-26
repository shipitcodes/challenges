import { createHash } from "node:crypto";
import { lstat, mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, sep } from "node:path";
import { create } from "tar";
import { starterManifestSchema } from "./schema.mjs";

const MAX_FILES = 200;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

function portable(path) {
  return path.split(sep).join("/");
}

async function collect(root, current = root) {
  const files = [];
  for (const entry of await readdir(current, { withFileTypes: true })) {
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

export async function packageStarter(manifestPath) {
  const parsed = starterManifestSchema.safeParse(
    JSON.parse(await readFile(manifestPath, "utf8")),
  );
  if (!parsed.success) throw new Error(`${manifestPath}: starter inválido.`);
  const templateRoot = join(dirname(manifestPath), "template");
  const files = await collect(templateRoot);
  if (files.length === 0 || files.length > MAX_FILES) {
    throw new Error(`${manifestPath}: cantidad de archivos inválida.`);
  }
  let total = 0;
  for (const file of files) {
    const info = await stat(join(templateRoot, file));
    if (info.size > MAX_FILE_BYTES) {
      throw new Error(`${manifestPath}: archivo demasiado grande ${file}.`);
    }
    total += info.size;
  }
  if (total > MAX_TOTAL_BYTES) {
    throw new Error(`${manifestPath}: el starter supera 10 MB.`);
  }

  const temporary = await mkdtemp(join(tmpdir(), "shipcode-starter-"));
  const archivePath = join(
    temporary,
    `${basename(dirname(manifestPath))}.tar.gz`,
  );
  try {
    await create(
      {
        cwd: templateRoot,
        file: archivePath,
        gzip: true,
        portable: true,
        noMtime: true,
      },
      files,
    );
    const archive = await readFile(archivePath);
    if (archive.length > MAX_TOTAL_BYTES) {
      throw new Error(`${manifestPath}: el archivo comprimido supera 10 MB.`);
    }
    return {
      manifest: parsed.data,
      archive,
      sha256: createHash("sha256").update(archive).digest("hex"),
      sizeBytes: archive.length,
    };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export function selectStarterPackagesForPublication(packages, catalog) {
  const startableChallenges = new Set(
    catalog.challenges
      .filter(
        (challenge) =>
          challenge.status === "available" || challenge.status === "beta",
      )
      .map((challenge) => challenge.slug),
  );
  return packages.filter(({ manifest }) =>
    startableChallenges.has(manifest.challengeSlug),
  );
}

// A version retired before production ever received it (its project stayed
// `soon` while it was current) has no record there: finalize answers 404
// `starter_not_found`, and there is nothing to retire. Any other failure, and
// any 404 for a version that is not retired, still stops the publication.
export function isUnpublishedRetiredStarter(manifest, status, responseText) {
  if (manifest.status !== "retired" || status !== 404) return false;
  try {
    return JSON.parse(responseText).error === "starter_not_found";
  } catch {
    return false;
  }
}
