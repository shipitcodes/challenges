import {
  copyFile,
  readFile,
  mkdir,
  writeFile,
  constants,
} from "node:fs/promises";
import { join } from "node:path";
import { slugSchema, stageFileSchema, testSpecSchema } from "./schema.mjs";

const [challenge, stage] = process.argv.slice(2);
if (!challenge || !stage)
  throw new Error("Uso: pnpm version:stage <challenge> <stage>");
slugSchema.parse(challenge);
slugSchema.parse(stage);
const root = join("challenges", challenge, "stages", stage);
const metadataPath = join(root, "stage.json");
const metadata = stageFileSchema.parse(
  JSON.parse(await readFile(metadataPath, "utf8")),
);
const source = join(root, "tests.json");
testSpecSchema.parse(JSON.parse(await readFile(source, "utf8")));
await mkdir(join(root, "revisions"), { recursive: true });
// Exclusive copy: rerunning must never replace an archived contract.
await copyFile(
  source,
  join(root, "revisions", `${metadata.revisionVersion}.json`),
  constants.COPYFILE_EXCL,
);
await writeFile(
  metadataPath,
  `${JSON.stringify({ ...metadata, revisionVersion: metadata.revisionVersion + 1 }, null, 2)}\n`,
);
console.log(
  `✓ ${challenge}/${stage}: contrato ${metadata.revisionVersion} archivado; edita tests.json para la revisión ${metadata.revisionVersion + 1}.`,
);
