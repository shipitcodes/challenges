import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileStageMedia } from "../scripts/guide-media.mjs";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;

async function stageDirectory() {
  const root = await mkdtemp(join(tmpdir(), "guide-media-"));
  await mkdir(join(root, "assets"));
  return root;
}

test("a cited svg is published and a fenced example is not", async (context) => {
  const root = await stageDirectory();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "assets", "tree.svg"), svg);

  const assets = await compileStageMedia(root, [
    {
      locale: "es",
      guide: [
        '![Árbol](assets/tree.svg "Cada hoja es un token")',
        "",
        "```md",
        "![faltante](assets/no-existe.svg)",
        "```",
        "",
        "```chart",
        "type: bar",
        "title: Comparaciones",
        "sin índice: 1000",
        "con índice: 12",
        "```",
        "",
        "```mermaid",
        "---",
        "title: Del byte al valor",
        "---",
        "flowchart LR",
        "  A --> B",
        "```",
      ].join("\n"),
    },
  ]);

  assert.equal(assets["tree.svg"].mediaType, "image/svg+xml");
  assert.match(assets["tree.svg"].body, /<svg/);
});

test("an uncited or unsafe image fails the stage", async (context) => {
  const root = await stageDirectory();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(
    join(root, "assets", "tree.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
  );

  await assert.rejects(
    () => compileStageMedia(root, [{ locale: "es", guide: "Sin figuras." }]),
    /no es una imagen segura/,
  );
});

test("a remote image must be https and a chart must be readable", async (context) => {
  const root = await mkdtemp(join(tmpdir(), "guide-media-"));
  context.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    () =>
      compileStageMedia(root, [
        { locale: "en", guide: "![Trap](javascript:alert(1))" },
      ]),
    /https o assets/,
  );
  await assert.rejects(
    () =>
      compileStageMedia(root, [
        {
          locale: "en",
          guide: "```chart\ntype: line\ntitle: Loss\nstep: 1\n```",
        },
      ]),
    /al menos dos valores/,
  );
});
