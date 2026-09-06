import { createHmac } from "node:crypto";
import { compileCatalog } from "./compiler.mjs";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}.`);
  return value;
}

const endpoint = required("SHIPCODE_CONTENT_SYNC_URL");
const secret = required("SHIPCODE_CONTENT_SYNC_SECRET");
const revision = required("GITHUB_SHA");
const catalog = await compileCatalog();
if (catalog.challenges.length === 0) {
  throw new Error("No se puede publicar un catálogo vacío.");
}
const body = JSON.stringify({
  repository: "shipitcodes/shipcode-challenges",
  revision,
  catalog,
});
const signature = createHmac("sha256", secret).update(body).digest("hex");
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-shipcode-signature": `sha256=${signature}`,
  },
  body,
});
if (!response.ok) {
  throw new Error(
    `Publicación rechazada (${response.status}): ${await response.text()}`,
  );
}
console.log(`✓ Release ${revision.slice(0, 7)} publicado.`);
