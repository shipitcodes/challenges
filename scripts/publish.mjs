import { createHmac } from "node:crypto";
import {
  catalogRequestBody,
  PUBLICATION_REPOSITORY as repository,
} from "./catalog-request.mjs";
import { compileCatalog } from "./compiler.mjs";
import {
  compileReferenceSolutions,
  MAX_SOLUTION_REQUEST_BYTES,
  referencePublicationPlan,
} from "./solutions.mjs";
import {
  isUnpublishedRetiredStarter,
  packageStarter,
  selectStarterPackagesForPublication,
} from "./starter-package.mjs";
import { manifests } from "./starters.mjs";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}.`);
  return value;
}

const endpoint = required("SHIPCODE_CONTENT_SYNC_URL");
const starterEndpoint = required("SHIPCODE_STARTER_SYNC_URL");
const solutionsEndpoint = required("SHIPCODE_SOLUTIONS_SYNC_URL");
const secret = required("SHIPCODE_CONTENT_SYNC_SECRET");
const revision = required("GITHUB_SHA");
const catalog = await compileCatalog();
if (catalog.challenges.length === 0) {
  throw new Error("No se puede publicar un catálogo vacío.");
}
const body = catalogRequestBody(catalog, { repository, revision });
const referencePlan = referencePublicationPlan(
  await compileReferenceSolutions(),
  { repository, revision },
);
const starterPaths = await manifests(
  new URL("../starters", import.meta.url).pathname,
);
// Complete every local, deterministic operation before the first external write.
const allPackagedStarters = await Promise.all(starterPaths.map(packageStarter));
const packagedStarters = selectStarterPackagesForPublication(
  allPackagedStarters,
  catalog,
);

async function responseError(response) {
  return (await response.text()).slice(0, 4_096);
}

async function request(url, options) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
}

const signature = createHmac("sha256", secret).update(body).digest("hex");
const response = await request(endpoint, {
  method: "POST",
  headers: {
    "content-encoding": "gzip",
    "content-type": "application/json",
    "x-shipcode-signature": `sha256=${signature}`,
  },
  body,
});
if (!response.ok) {
  throw new Error(
    `Publicación rechazada (${response.status}): ${await responseError(response)}`,
  );
}
console.log(`✓ Release ${revision.slice(0, 7)} publicado.`);

for (const payload of referencePlan) {
  const requestBody = JSON.stringify(payload);
  if (Buffer.byteLength(requestBody) > MAX_SOLUTION_REQUEST_BYTES) {
    const stage = payload.stage?.stageSlug ?? payload.trackSlug;
    throw new Error(
      `${payload.challengeSlug}/${payload.trackSlug}/${stage} supera el tamaño de la petición.`,
    );
  }
  const requestSignature = createHmac("sha256", secret)
    .update(requestBody)
    .digest("hex");
  const result = await request(solutionsEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-shipcode-signature": `sha256=${requestSignature}`,
    },
    body: requestBody,
  });
  if (!result.ok) {
    throw new Error(
      `Solución rechazada (${result.status}): ${await responseError(result)}`,
    );
  }
  if (payload.action === "upsert") {
    console.log(
      `✓ ${payload.challengeSlug}/${payload.trackSlug}/${payload.stage.stageSlug}`,
    );
  } else {
    console.log(
      `✓ ${payload.challengeSlug}/${payload.trackSlug} conserva ${payload.stageSlugs.length} etapa(s).`,
    );
  }
}

// Resolves to null when finalize reports a retired version production never had.
async function signedRequest(payload) {
  const requestBody = JSON.stringify(payload);
  const requestSignature = createHmac("sha256", secret)
    .update(requestBody)
    .digest("hex");
  const result = await request(starterEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-shipcode-signature": `sha256=${requestSignature}`,
    },
    body: requestBody,
  });
  if (!result.ok) {
    const text = await responseError(result);
    if (
      payload.action === "finalize" &&
      isUnpublishedRetiredStarter(
        payload.artifact.manifest,
        result.status,
        text,
      )
    ) {
      return null;
    }
    throw new Error(`Starter rechazado (${result.status}): ${text}`);
  }
  return result.json();
}

for (const packaged of packagedStarters) {
  const artifact = {
    manifest: packaged.manifest,
    sha256: packaged.sha256,
    sizeBytes: packaged.sizeBytes,
  };
  const prepared = await signedRequest({
    action: "prepare",
    repository,
    revision,
    artifact,
  });
  if (prepared.uploadRequired) {
    const uploaded = await request(prepared.signedUrl, {
      method: "PUT",
      headers: {
        "cache-control": "max-age=3600",
        "content-type": "application/gzip",
        "x-upsert": "false",
      },
      body: packaged.archive,
    });
    if (!uploaded.ok) {
      throw new Error(
        `No se pudo subir ${packaged.manifest.slug}@${packaged.manifest.version} (${uploaded.status}).`,
      );
    }
  }
  const finalized = await signedRequest({
    action: "finalize",
    repository,
    revision,
    artifact,
  });
  const label = `${packaged.manifest.slug}@${packaged.manifest.version}`;
  if (finalized === null) {
    console.log(`· ${label} nunca se publicó; no hay nada que retirar.`);
    continue;
  }
  console.log(`✓ ${label} ${packaged.manifest.status}.`);
}
