import { compileCatalog } from "./compiler.mjs";
import { compileReferenceSolutions } from "./solutions.mjs";
import { validateStarters } from "./starters.mjs";

const catalog = await compileCatalog();
const references = await compileReferenceSolutions();
const starters = await validateStarters(
  new URL("../starters", import.meta.url).pathname,
  catalog,
);
const stages = catalog.challenges.reduce(
  (total, challenge) => total + (challenge.stages?.length ?? 0),
  0,
);
const referenceStages = references.challenges.reduce(
  (total, challenge) =>
    total +
    challenge.tracks.reduce((count, track) => count + track.stages.length, 0),
  0,
);
console.log(
  `✓ ${catalog.challenges.length} proyecto(s), ${stages} etapa(s), ${starters} starter(s) y ${referenceStages} solución(es) de referencia válidos.`,
);
