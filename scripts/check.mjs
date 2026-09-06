import { compileCatalog } from "./compiler.mjs";
import { validateStarters } from "./starters.mjs";

const catalog = await compileCatalog();
const starters = await validateStarters(
  new URL("../starters", import.meta.url).pathname,
  catalog,
);
const stages = catalog.challenges.reduce(
  (total, challenge) => total + (challenge.stages?.length ?? 0),
  0,
);
console.log(
  `✓ ${catalog.challenges.length} proyecto(s), ${stages} etapa(s) y ${starters} starter(s) válidos.`,
);
