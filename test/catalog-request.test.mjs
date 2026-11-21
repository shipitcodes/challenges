import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import {
  catalogRequestBody,
  MAX_CATALOG_REQUEST_BYTES,
  PUBLICATION_REPOSITORY,
} from "../scripts/catalog-request.mjs";
import { compileCatalog } from "../scripts/compiler.mjs";

const meta = { repository: PUBLICATION_REPOSITORY, revision: "a".repeat(40) };

test("the repository catalog fits in one gzip publication request", async () => {
  const catalog = await compileCatalog();
  const body = catalogRequestBody(catalog, meta);
  assert.ok(body.length <= MAX_CATALOG_REQUEST_BYTES);
  assert.equal(
    gunzipSync(body).toString("utf8"),
    JSON.stringify({ ...meta, catalog }),
  );
});

test("a catalog that does not fit compressed fails before any request", () => {
  // Random base64 barely compresses: 6.7 MiB of text stays above 4 MiB.
  const catalog = {
    formatVersion: 1,
    challenges: [
      { slug: "noise", guide: randomBytes(5 << 20).toString("base64") },
    ],
  };
  assert.throws(
    () => catalogRequestBody(catalog, meta),
    /El catálogo comprimido ocupa \d+ bytes; el máximo es 4194304\./,
  );
});
