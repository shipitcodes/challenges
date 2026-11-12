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

test("DNS pointer targets and consumed offsets match the decoded names", async () => {
  // Independent reader: follows backward pointers and returns the offset after
  // the name in the original position, so every later field depends on it.
  const readName = (bytes, start) => {
    const labels = [];
    let offset = start;
    let next;
    let length = 1;
    for (;;) {
      assert.ok(offset < bytes.length, "name past the end");
      const byte = bytes[offset];
      if ((byte & 0xc0) === 0xc0) {
        assert.ok(offset + 1 < bytes.length, "truncated pointer");
        const target = bytes.readUInt16BE(offset) & 0x3fff;
        assert.ok(target < offset, "pointer must point backwards");
        next ??= offset + 2;
        offset = target;
      } else {
        assert.equal(byte & 0xc0, 0, "reserved label type");
        if (byte === 0)
          return { name: labels.join(".") + ".", next: next ?? offset + 1 };
        length += byte + 1;
        assert.ok(length <= 255, "name longer than 255 bytes");
        labels.push(bytes.toString("latin1", offset + 1, offset + 1 + byte));
        offset += byte + 1;
      }
    }
  };
  const names = (hex) => {
    const bytes = Buffer.from(hex, "hex");
    const counts = [4, 6, 8, 10].map((at) => bytes.readUInt16BE(at));
    const found = [];
    let offset = 12;
    for (let index = 0; index < counts[0]; index++) {
      const question = readName(bytes, offset);
      found.push(`;${question.name}`);
      offset = question.next + 4;
    }
    for (let index = 0; index < counts[1] + counts[2] + counts[3]; index++) {
      const owner = readName(bytes, offset);
      const type = bytes.readUInt16BE(owner.next);
      const start = owner.next + 10;
      const end = start + bytes.readUInt16BE(owner.next + 8);
      const target =
        type === 2 ? readName(bytes.subarray(0, end), start) : null;
      if (target) assert.equal(target.next, end, "NS name must fill RDLENGTH");
      found.push(target ? `${owner.name} NS ${target.name}` : owner.name);
      offset = end;
    }
    assert.equal(offset, bytes.length, "trailing bytes");
    return found;
  };
  for (const item of await cases("dns-resolver", "name-compression")) {
    const packets = item.stdin
      .split("\n")
      .filter((line) => line.startsWith("decode "))
      .map((line) => line.slice(7));
    const last = packets.at(-1);
    if (item.expect.exit_code !== 0) {
      assert.throws(() => names(last), item.key);
      continue;
    }
    const printed = item.expect.stdout_equals
      .split("\n")
      .filter((line) => line && !line.startsWith(";; "))
      .map((line) => {
        const fields = line.split(" ");
        // <owner> <ttl> <class> <type> <rdata>, or ;<name> <class> <type>
        return fields[3] === "NS" ? `${fields[0]} NS ${fields[4]}` : fields[0];
      });
    assert.deepEqual(printed, packets.flatMap(names), item.key);
  }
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

// Garbage collector transcripts: an independent oracle recomputes every
// snapshotted collection (`roots`, optional `remembered`, `walk`, then
// `mark`/`gc`/`minor`/`compact`) from the expected output itself.
const GC_OUTPUT = new Set([
  "print",
  "walk",
  "peek",
  "roots",
  "mark",
  "gc",
  "free",
  "stats",
  "minor",
  "remembered",
  "compact",
]);

function gcEntries(stdout) {
  const lines = stdout.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("walk: ")) {
      const [, used, size] = /^walk: used=(\d+)\/(\d+)$/.exec(line);
      const blocks = [];
      while (lines[i + 1]?.startsWith("  ")) blocks.push(gcBlock(lines[++i]));
      entries.push({ cmd: "walk", used: +used, size: +size, blocks });
    } else if (/^gc \d+ /.test(line)) {
      const m =
        /^gc \d+ (full|minor|compact) (manual|auto): marked=(\d+)\/(\d+) freed=(\d+)\/(\d+)(?: promoted=(\d+))?(?: moved=(\d+)\/(\d+))? used=(\d+)\/\d+$/.exec(
          line,
        );
      assert.ok(m, line);
      entries.push({
        cmd: m[1] === "full" ? "gc" : m[1],
        auto: m[2] === "auto",
        marked: [+m[3], +m[4]],
        freed: [+m[5], +m[6]],
        promoted: m[7] === undefined ? undefined : +m[7],
        moved: m[8] === undefined ? undefined : [+m[8], +m[9]],
        used: +m[10],
      });
    } else {
      const cmd = /^(roots|remembered|mark):/.exec(line)?.[1] ?? "other";
      const refs = [...line.matchAll(/@(\d+)/g)].map((match) => +match[1]);
      entries.push({ cmd, refs, line });
    }
  }
  return entries;
}

function gcBlock(line) {
  const m =
    /^ {2}@(\d+) (record|string|free) (\d+)(?: (.*?))?(?: \((old|age (\d))\))?$/.exec(
      line,
    );
  assert.ok(m, line);
  const block = { addr: +m[1], kind: m[2], size: +m[3], age: null };
  if (m[5]) block.age = m[5] === "old" ? "old" : +m[6];
  if (block.kind === "record")
    block.fields = m[4] === "[]" ? [] : m[4].slice(1, -1).split(", ");
  if (block.kind === "string") block.text = JSON.parse(m[4]);
  return block;
}

// Pairs each output-producing statement with its entry; `new`/`str` may be
// preceded by automatic collections.
function gcStatements(stdin, entries) {
  const statements = stdin
    .split("\n")
    .map((line) => line.trim().split(/[ \t]+/)[0])
    .filter((word) => word && !word.startsWith("#"));
  const paired = [];
  let next = 0;
  for (const cmd of statements) {
    if (cmd === "new" || cmd === "str")
      while (entries[next]?.auto)
        paired.push({ cmd: "auto", entry: entries[next++] });
    if (!GC_OUTPUT.has(cmd)) {
      paired.push({ cmd });
      continue;
    }
    if (next >= entries.length) break;
    assert.equal(entries[next].cmd === "other" ? cmd : entries[next].cmd, cmd);
    paired.push({ cmd, entry: entries[next++] });
  }
  assert.equal(next, entries.length, "every output line has a statement");
  return paired;
}

function gcExpectedAfter(walk, live, kind, promote) {
  const young = (block) => promote > 0 && block.age !== "old";
  const survivors = walk.blocks.filter(
    (block) =>
      block.kind !== "free" &&
      (live.has(block.addr) || (kind === "minor" && !young(block))),
  );
  let promoted = 0;
  const moved = [0, 0];
  const forward = new Map();
  let cursor = 0;
  for (const block of survivors) {
    forward.set(block.addr, kind === "compact" ? cursor : block.addr);
    if (kind === "compact" && cursor !== block.addr) {
      moved[0]++;
      moved[1] += block.size;
    }
    cursor += block.size;
  }
  const objects = survivors.map((block) => {
    const copy = { ...block, addr: forward.get(block.addr) };
    if (copy.fields)
      copy.fields = copy.fields.map((field) =>
        field.startsWith("@") ? `@${forward.get(+field.slice(1))}` : field,
      );
    if (live.has(block.addr) && young(block)) {
      copy.age = block.age + 1 === promote ? "old" : block.age + 1;
      if (copy.age === "old") promoted++;
    }
    return copy;
  });
  const blocks = [];
  let end = 0;
  for (const block of objects) {
    if (block.addr > end)
      blocks.push({
        addr: end,
        kind: "free",
        size: block.addr - end,
        age: null,
      });
    blocks.push(block);
    end = block.addr + block.size;
  }
  if (end < walk.size)
    blocks.push({ addr: end, kind: "free", size: walk.size - end, age: null });
  return { blocks, promoted, moved, forward, used: cursor };
}

test("garbage-collector collections keep exactly the reachable objects, honor the remembered set, and age survivors", async () => {
  const checked = { walk: 0, mark: 0, gc: 0, minor: 0, compact: 0 };
  for (const stage of await readdir("challenges/garbage-collector/stages")) {
    for (const item of await cases("garbage-collector", stage)) {
      const config = /^heap (\d+)(.*)$/m.exec(item.stdin);
      if (!config || item.expect.stdout_equals === "") continue;
      const label = `${stage}/${item.key}`;
      const promote = +(/promote=(\d)/.exec(config[2])?.[1] ?? 0);
      const entries = gcEntries(item.expect.stdout_equals);
      for (const walk of entries.filter((entry) => entry.cmd === "walk")) {
        checked.walk++;
        let end = 0;
        let used = 0;
        const objects = new Set();
        walk.blocks.forEach((block, index) => {
          assert.equal(block.addr, end, `${label}: blocks tile the heap`);
          end += block.size;
          if (block.kind === "free") {
            assert.notEqual(
              walk.blocks[index + 1]?.kind,
              "free",
              `${label}: free blocks coalesce`,
            );
            return;
          }
          used += block.size;
          objects.add(block.addr);
          const payload = block.fields
            ? 8 * block.fields.length
            : 8 * Math.ceil(block.text.length / 8);
          assert.equal(block.size, 8 + payload, `${label}: object size`);
        });
        assert.equal(end, walk.size, `${label}: walk covers the heap`);
        assert.equal(used, walk.used, `${label}: used bytes`);
        for (const block of walk.blocks)
          for (const field of block.fields ?? [])
            if (field.startsWith("@"))
              assert.ok(
                objects.has(+field.slice(1)),
                `${label}: no dangling pointer`,
              );
      }
      const paired = gcStatements(item.stdin, entries);
      paired.forEach(({ cmd, entry }, index) => {
        if (!["mark", "gc", "minor", "compact"].includes(cmd)) return;
        const walk = paired[index - 1]?.entry;
        const hasRemembered = paired[index - 2]?.cmd === "remembered";
        const roots = paired[index - (hasRemembered ? 3 : 2)]?.entry;
        if (walk?.cmd !== "walk" || roots?.cmd !== "roots") return;
        if (cmd === "minor")
          assert.ok(hasRemembered, `${label}: minor snapshot`);
        const remembered = hasRemembered ? paired[index - 2].entry.refs : [];
        const byAddr = new Map(walk.blocks.map((block) => [block.addr, block]));
        const young = (addr) => promote > 0 && byAddr.get(addr).age !== "old";
        const follow = cmd === "minor" ? young : () => true;
        const live = new Set();
        const pending = roots.refs.filter(follow);
        for (const addr of remembered)
          for (const field of byAddr.get(addr).fields ?? [])
            if (field.startsWith("@") && follow(+field.slice(1)))
              pending.push(+field.slice(1));
        while (pending.length > 0) {
          const addr = pending.pop();
          if (live.has(addr)) continue;
          live.add(addr);
          for (const field of byAddr.get(addr).fields ?? [])
            if (field.startsWith("@") && follow(+field.slice(1)))
              pending.push(+field.slice(1));
        }
        const liveBytes = [...live].reduce(
          (sum, addr) => sum + byAddr.get(addr).size,
          0,
        );
        checked[cmd]++;
        if (cmd === "mark") {
          assert.deepEqual(
            entry.refs,
            [...live].sort((a, b) => a - b),
            label,
          );
          assert.ok(
            entry.line.startsWith(`mark: marked=${live.size}/${liveBytes}`),
            label,
          );
          return;
        }
        assert.deepEqual(
          entry.marked,
          [live.size, liveBytes],
          `${label}: marked`,
        );
        const candidates = walk.blocks.filter(
          (block) =>
            block.kind !== "free" && (cmd !== "minor" || young(block.addr)),
        );
        const dead = candidates.filter((block) => !live.has(block.addr));
        assert.deepEqual(
          entry.freed,
          [dead.length, dead.reduce((sum, block) => sum + block.size, 0)],
          `${label}: freed`,
        );
        const expected = gcExpectedAfter(walk, live, cmd, promote);
        assert.equal(
          entry.promoted,
          promote > 0 ? expected.promoted : undefined,
          `${label}: promoted`,
        );
        if (cmd === "compact")
          assert.deepEqual(entry.moved, expected.moved, `${label}: moved`);
        const after = paired[index + 1]?.entry;
        if (after?.cmd === "walk")
          assert.deepEqual(
            after.blocks,
            expected.blocks,
            `${label}: heap after ${cmd}`,
          );
        const rootsAfter = paired
          .slice(index + 1)
          .find((item) => item.cmd !== "walk");
        if (cmd === "compact" && rootsAfter?.cmd === "roots")
          assert.deepEqual(
            rootsAfter.entry.refs,
            roots.refs.map((addr) => expected.forward.get(addr)),
            `${label}: roots after compact`,
          );
      });
    }
  }
  for (const [kind, count] of Object.entries(checked))
    assert.ok(count >= 4, `few ${kind} checks: ${count}`);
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
