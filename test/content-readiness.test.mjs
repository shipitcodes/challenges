import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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
    // A `soon` project may announce its curriculum before any stage exists.
    const stages = await readdir(`challenges/${project}/stages`).catch(
      (error) => (error.code === "ENOENT" ? [] : Promise.reject(error)),
    );
    for (const stage of stages) {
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

const GREP_STAGES = [
  "literal-search",
  "stdin-exit-status",
  "ignore-case",
  "invert-and-number",
  "count-and-files",
  "quiet-and-silent",
  "pattern-syntax",
  "repetition",
  "alternation-and-groups",
  "recursive-search",
  "binary-files",
  "streaming-input",
  "color-output",
];

// Decodes the printf escapes used by the grep scenarios into real bytes.
function printfBytes(format) {
  const bytes = [];
  for (let index = 0; index < format.length; index++) {
    if (format[index] !== "\\") {
      bytes.push(...Buffer.from(format[index], "utf8"));
      continue;
    }
    const escape = format.slice(index + 1).match(/^(n|\\|[0-7]{1,3})/)?.[0];
    assert.ok(escape, `unexpected printf escape in ${format}`);
    bytes.push(
      escape === "n" ? 10 : escape === "\\" ? 92 : Number.parseInt(escape, 8),
    );
    index += escape.length;
  }
  return Buffer.from(bytes);
}

async function filesUnder(root) {
  const found = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) found.push(...(await filesUnder(path)));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

test("grep literal scenarios select exactly the lines that contain the pattern", async () => {
  let checked = 0;
  for (const item of await cases("grep", "literal-search")) {
    const scenario = /^printf '([^']*)' \| mygrep '?([^'|]*?)'?\n$/.exec(
      item.stdin,
    );
    if (!scenario) continue;
    const text = printfBytes(scenario[1]);
    const pattern = Buffer.from(scenario[2], "utf8");
    const selected = [];
    for (let start = 0; start < text.length;) {
      const newline = text.indexOf(10, start);
      const end = newline < 0 ? text.length : newline;
      const line = text.subarray(start, end);
      if (line.includes(pattern)) selected.push(line, Buffer.from("\n"));
      start = end + 1;
    }
    assert.equal(
      item.expect.stdout_equals,
      Buffer.concat(selected).toString("utf8"),
      item.key,
    );
    checked++;
  }
  assert.ok(checked >= 6, `only ${checked} literal scenarios were checked`);
});

test("grep binary fixtures contain real NUL bytes and scenarios embed no raw or escaped NULs", async (context) => {
  for (const stage of GREP_STAGES) {
    for (const item of await cases("grep", stage)) {
      assert.ok(!item.stdin.includes("\0"), `${stage}/${item.key}: raw NUL`);
      assert.ok(
        !/\\x|\\u00/.test(item.stdin),
        `${stage}/${item.key}: non-portable escape`,
      );
    }
  }
  const root = await mkdtemp(join(tmpdir(), "grep-fixtures-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const item of await cases("grep", "binary-files")) {
    const work = await mkdtemp(join(root, "case-"));
    await mkdir(join(work, "bin"));
    // Stand-in that only records what it receives on stdin.
    await writeFile(
      join(work, "bin", "mygrep"),
      '#!/bin/sh\ncat > "$(dirname "$0")/stdin.$$"\n',
      { mode: 0o755 },
    );
    const result = spawnSync("sh", ["-e", "-c", item.stdin], {
      cwd: work,
      env: { ...process.env, PATH: `${join(work, "bin")}:${process.env.PATH}` },
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30_000,
    });
    assert.equal(result.status, 0, item.key);
    const contents = await Promise.all(
      (await filesUnder(work)).map((path) => readFile(path)),
    );
    assert.ok(
      contents.some((bytes) => bytes.includes(0)),
      `${item.key}: no fixture holds a NUL byte`,
    );
    if (item.key === "window-is-first-8192-bytes") {
      assert.equal((await readFile(join(work, "dentro.log"))).indexOf(0), 8191);
      assert.equal((await readFile(join(work, "fuera.log"))).indexOf(0), 8192);
    }
  }
});

test("grep expectations agree with GNU grep wherever the contract follows it", async (context) => {
  const version = spawnSync("grep", ["--version"], { encoding: "utf8" });
  const found = /GNU grep\)? (\d+)\.(\d+)/.exec(version.stdout ?? "");
  if (!found || Number(found[1]) * 100 + Number(found[2]) < 305) {
    context.skip("GNU grep 3.5 or newer is not available");
    return;
  }
  let harness;
  for (const version of await readdir("starters/grep/go")) {
    const root = join("starters/grep/go", version);
    if ((await json(join(root, "starter.json"))).status === "active")
      harness = join(root, "template/harness/run.sh");
  }
  const project = await mkdtemp(join(tmpdir(), "grep-oracle-"));
  context.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "harness"));
  await mkdir(join(project, ".shipcode"));
  await cp(harness, join(project, "harness/run.sh"));
  // GNU grep behind the real harness, with its messages renamed to mygrep.
  await writeFile(
    join(project, ".shipcode/mygrep"),
    [
      "#!/bin/sh",
      "unset GREP_COLOR GREP_COLORS",
      'err=$(mktemp "${TMPDIR:-/tmp}/grep-oracle.XXXXXX")',
      'grep "$@" 2>"$err"',
      "status=$?",
      "sed 's/^grep: /mygrep: /' \"$err\" >&2",
      'rm -f "$err"',
      "exit $status",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  // Documented differences: GNU walks directories in readdir order (so only
  // the multiset of lines is compared), inspects a larger binary window and
  // answers an unknown --color value with --help.
  const unordered = new Set([
    "recursive-search/recursive-search-names-files",
    "recursive-search/depth-first-byte-order",
    "recursive-search/no-operand-searches-current-directory",
    "recursive-search/hidden-files-are-included",
    "recursive-search/recursive-count-and-list",
    "recursive-search/combined-flags-ric",
    "recursive-search/recursive-no-filename-and-numbers",
    "color-output/color-in-pipelines",
  ]);
  const divergent = new Set([
    "binary-files/window-is-first-8192-bytes",
    "color-output/invalid-color-value",
  ]);
  for (const stage of GREP_STAGES) {
    for (const item of await cases("grep", stage)) {
      const id = `${stage}/${item.key}`;
      if (divergent.has(id)) continue;
      const result = spawnSync("sh", ["harness/run.sh"], {
        cwd: project,
        input: item.stdin,
        timeout: 60_000,
      });
      const stdout = result.stdout.toString("utf8");
      assert.equal(result.status, item.expect.exit_code, id);
      if (unordered.has(id)) {
        assert.deepEqual(
          stdout.split("\n").sort(),
          item.expect.stdout_equals.split("\n").sort(),
          id,
        );
      } else {
        assert.equal(stdout, item.expect.stdout_equals, id);
      }
    }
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
