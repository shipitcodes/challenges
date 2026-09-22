import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  cp,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compileCatalog } from "../scripts/compiler.mjs";

const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const cases = async (slug, stage) =>
  (await json(`challenges/${slug}/stages/${stage}/tests.json`)).tests;

async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), "content-readiness-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "challenges"));
  await cp("technologies.json", join(root, "technologies.json"));
  await cp("challenges/mcp-server", join(root, "challenges/mcp-server"), {
    recursive: true,
  });
  return root;
}

test("readiness blockers prevent starting a project and soon exports no executable stages", async (context) => {
  const root = await fixture(context);
  const path = join(root, "challenges/mcp-server");
  await writeFile(
    join(path, "readiness.json"),
    JSON.stringify({
      blockers: [
        {
          key: "integration",
          reason: "Missing integration",
          exitCriteria: "Verify real requests",
        },
      ],
    }),
  );
  await assert.rejects(
    compileCatalog(root),
    /bloqueos de preparación.*integration/,
  );
  const metadata = await json(join(path, "challenge.json"));
  await writeFile(
    join(path, "challenge.json"),
    JSON.stringify({ ...metadata, status: "soon" }),
  );
  const catalog = await compileCatalog(root);
  assert.equal(catalog.challenges[0].stages, undefined);
});

test("acknowledgement-only tests cannot be re-enabled by deleting readiness blockers", async (context) => {
  const root = await fixture(context);
  const path = join(
    root,
    "challenges/mcp-server/stages/json-rpc-loop/tests.json",
  );
  const spec = await json(path);
  spec.tests[0].expect.stdout_equals = '{"capability":"ping","status":"ok"}\n';
  await writeFile(path, JSON.stringify(spec));
  await assert.rejects(compileCatalog(root), /no evalúa funcionalidad/);
});

test("compiled revisions preserve versions without leaking source-only metadata", async (context) => {
  const root = await fixture(context);
  const catalog = await compileCatalog(root);
  const stage = catalog.challenges[0].stages.find(
    (item) => item.stableKey === "mcp-handshake",
  );
  assert.equal(stage.revision.version, 2);
  assert.equal("revisionVersion" in stage, false);
  await rm(
    join(root, "challenges/mcp-server/stages/mcp-handshake/revisions/1.json"),
  );
  await assert.rejects(compileCatalog(root), /revisions.*1\.json/);
});

test("every localized JSON example parses as JSON or explicit line-delimited JSON", async () => {
  for (const project of await readdir("challenges")) {
    for (const stage of await readdir(`challenges/${project}/stages`)) {
      const root = `challenges/${project}/stages/${stage}`;
      for (const file of (await readdir(root)).filter((name) =>
        /^guide\..+\.md$/.test(name),
      )) {
        const source = await readFile(`${root}/${file}`, "utf8");
        for (const match of source.matchAll(
          /^[ \t]*```json[^\n]*\n([\s\S]*?)^[ \t]*```/gm,
        )) {
          try {
            JSON.parse(match[1]);
          } catch {
            assert.ok(
              ["vector-search-engine", "mcp-server"].includes(project),
              `${root}/${file}: invalid JSON example`,
            );
            for (const line of match[1].trim().split("\n")) {
              assert.doesNotThrow(
                () => JSON.parse(line),
                `${root}/${file}: invalid JSON line`,
              );
            }
          }
        }
      }
    }
  }
});

test("HMAC expected digests match the supplied key bytes", async () => {
  for (const item of await cases("hash-functions", "hmac")) {
    if (item.expect.exit_code !== 0) continue;
    const input = JSON.parse(item.stdin);
    const digest = createHmac("sha256", Buffer.from(input.keyHex, "hex"))
      .update(input.text, "utf8")
      .digest("hex");
    assert.equal(JSON.parse(item.expect.stdout_equals).hex, digest, item.key);
  }
});

test("DNS pointer targets and consumed offsets match the repaired examples", async () => {
  const tests = await cases("dns-resolver", "name-compression");
  const example = JSON.parse(tests[0].stdin);
  const bytes = Buffer.from(example.packetHex, "hex");
  const pointer = bytes.readUInt16BE(example.offset) & 0x3fff;
  assert.equal(pointer, 0);
  assert.equal(bytes.subarray(pointer + 1, pointer + 4).toString(), "www");
  const prefixed = tests.find((item) => item.key === "case-08");
  const input = JSON.parse(prefixed.stdin);
  const packet = Buffer.from(input.packetHex, "hex");
  const afterLabel = input.offset + 1 + packet[input.offset];
  assert.equal(packet[afterLabel] & 0xc0, 0xc0);
  assert.equal(
    JSON.parse(prefixed.expect.stdout_equals).nextOffset,
    afterLabel + 2,
  );
});

test("grep substring expectations include every selected line and binary fixtures contain NUL bytes", async () => {
  for (const item of await cases("grep", "literal-search")) {
    if (item.expect.exit_code !== 0) continue;
    const input = JSON.parse(item.stdin);
    const lines = input.text.split("\n");
    if (lines.at(-1) === "") lines.pop();
    assert.deepEqual(
      JSON.parse(item.expect.stdout_equals).matches,
      lines.filter((line) => line.includes(input.pattern)),
      item.key,
    );
  }
  const examples = await cases("grep", "recursive-search");
  for (const key of ["representative-case", "case-06", "case-18"]) {
    const input = JSON.parse(examples.find((item) => item.key === key).stdin);
    assert.ok(
      Object.values(input.tree).some((value) => value.includes("\0")),
      key,
    );
    assert.ok(
      Object.values(input.tree).every((value) => !value.includes("\\u0000")),
      key,
    );
  }
});

test("minor collection never reclaims roots or remembered targets and never promotes unreachable objects", async () => {
  for (const item of await cases("garbage-collector", "generational")) {
    if (item.expect.exit_code !== 0) continue;
    const input = JSON.parse(item.stdin);
    const output = JSON.parse(item.expect.stdout_equals);
    const live = new Set([
      ...input.roots,
      ...input.oldRefs.map((pair) => pair[1]),
    ]);
    assert.ok(
      output.collected.every((id) => !live.has(id)),
      item.key,
    );
    assert.ok(
      output.promoted.every((id) => live.has(id)),
      item.key,
    );
    assert.equal(
      new Set(output.remembered).size,
      output.remembered.length,
      item.key,
    );
  }
});

test("NFA complexity checks use pathological inputs rather than self-declared counters", async () => {
  const tests = await cases("regex-engine", "nfa-simulation");
  assert.ok(
    tests.some(
      (item) =>
        item.key === "long-ambiguous-rejection" &&
        JSON.parse(item.stdin).text.length > 4_000,
    ),
  );
  assert.ok(
    tests.every((item) => !item.expect.stdout_equals?.includes("stepsAtMost")),
  );
});

test("regex success examples agree with an independent matcher on the shared syntax", async () => {
  for (const stage of await readdir("challenges/regex-engine/stages")) {
    for (const item of await cases("regex-engine", stage)) {
      if (item.expect.exit_code !== 0) continue;
      const input = JSON.parse(item.stdin);
      // Do not run a backtracking reference on the intentionally pathological cases.
      if (input.text.length > 1_000) continue;
      const expected = JSON.parse(item.expect.stdout_equals);
      if (input.op === "replace") {
        const output = input.text.replace(
          new RegExp(input.pattern, input.all ? "g" : ""),
          input.replacement.replaceAll("$0", () => "$&"),
        );
        assert.equal(output, expected.text, `${stage}/${item.key}`);
        continue;
      }
      const expression =
        input.op === "match"
          ? `^(?:${input.pattern})`
          : input.op === "nfa-match"
            ? `^(?:${input.pattern})$`
            : input.pattern;
      const match = new RegExp(expression).exec(input.text);
      const actual = { matched: match !== null };
      if (match && "span" in expected)
        actual.span = [match.index, match.index + match[0].length];
      if (match && "groups" in expected)
        actual.groups = match.slice(1).map((value) => value ?? null);
      assert.deepEqual(actual, expected, `${stage}/${item.key}`);
    }
  }
});
