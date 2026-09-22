import { readFile } from "node:fs/promises";
import { compileCatalog } from "./compiler.mjs";
import { manifests } from "./starters.mjs";

const catalog = await compileCatalog();
const active = new Map();
for (const path of await manifests(
  new URL("../starters", import.meta.url).pathname,
)) {
  const manifest = JSON.parse(await readFile(path, "utf8"));
  if (manifest.status === "active") {
    active.set(
      `${manifest.challengeSlug}/${manifest.trackSlug}`,
      manifest.version,
    );
  }
}

console.log(
  "| Project | Status | Locales | Planned stages | Startable stages | Active tracks | Blockers |",
);
console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: |");
for (const challenge of catalog.challenges.toSorted((a, b) =>
  a.slug.localeCompare(b.slug),
)) {
  const activeTracks = challenge.languages.filter((track) =>
    active.has(`${challenge.slug}/${track}`),
  ).length;
  let blockers = 0;
  try {
    blockers = JSON.parse(
      await readFile(
        new URL(
          `../challenges/${challenge.slug}/readiness.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    ).blockers.length;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  console.log(
    `| ${challenge.slug} | ${challenge.status} | ${Object.keys(challenge.content).length} | ${challenge.stageCount} | ${challenge.stages?.length ?? 0} | ${activeTracks}/${challenge.languages.length} | ${blockers} |`,
  );
}
