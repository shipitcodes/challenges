import { execFile, spawnSync } from "node:child_process";
import {
  cp,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { manifests } from "./starters.mjs";

const execute = promisify(execFile);
const requestedTrack = process.argv
  .find((argument) => argument.startsWith("--track="))
  ?.slice(8);
const allowMissing = process.argv.includes("--allow-missing");
const root = new URL("../starters", import.meta.url).pathname;
let checked = 0;
let skipped = 0;

function commandAvailable(name) {
  return (
    spawnSync("sh", ["-c", `command -v -- "$1"`, "sh", name], {
      stdio: "ignore",
    }).status === 0
  );
}

function configCommands(source) {
  const commands = {};
  for (const line of source.split("\n")) {
    const match = /^(build|run):\s*(.+)\s*$/.exec(line);
    if (match) commands[match[1]] = match[2];
  }
  if (!commands.run) throw new Error("shipcode.yml no declara run.");
  return commands;
}

async function files(root, current = root) {
  const found = [];
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) found.push(...(await files(root, path)));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

async function syntaxCheck(track, root) {
  const allFiles = await files(root);
  if (track === "python") {
    const sources = allFiles.filter((path) => path.endsWith(".py"));
    if (sources.length > 0) {
      await execute("python3", ["-m", "py_compile", ...sources], { cwd: root });
    }
  }
  if (track === "js" || track === "ts") {
    await execute("bun", ["install", "--ignore-scripts"], { cwd: root });
    await execute("bun", ["check"], { cwd: root });
    await execute("bun", ["lint", "src"], { cwd: root });
    await execute("bun", ["fmt", "--check", "src"], { cwd: root });
  }
}

async function firstInput(challenge) {
  const stages = new URL(`../challenges/${challenge}/stages/`, import.meta.url)
    .pathname;
  const candidates = await Promise.all(
    (await readdir(stages)).map(async (name) => {
      const metadata = JSON.parse(
        await readFile(join(stages, name, "stage.json"), "utf8"),
      );
      const spec = JSON.parse(
        await readFile(join(stages, name, "tests.json"), "utf8"),
      );
      return { position: metadata.position, input: spec.tests[0]?.stdin };
    }),
  );
  return (
    candidates
      .sort((a, b) => a.position - b.position)
      .find((item) => item.input !== undefined)?.input ?? "{}\n"
  );
}

for (const manifestPath of await manifests(root)) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.status !== "active") continue;
  if (requestedTrack && manifest.trackSlug !== requestedTrack) continue;

  const missing = manifest.requirements
    .map((requirement) => requirement.name)
    .filter((name) => !commandAvailable(name));
  if (missing.length > 0) {
    if (!allowMissing) {
      throw new Error(`${manifestPath}: faltan ${missing.join(", ")}.`);
    }
    console.warn(`↷ ${manifest.slug}: faltan ${missing.join(", ")}.`);
    skipped++;
    continue;
  }

  const temporary = await mkdtemp(join(tmpdir(), "shipcode-smoke-"));
  try {
    const template = join(dirname(manifestPath), "template");
    await cp(template, temporary, { recursive: true });
    const values = {
      project_name: "smoke-project",
      challenge_slug: manifest.challengeSlug,
      track_slug: manifest.trackSlug,
      content_locale: "es",
    };
    for (const path of manifest.renderPaths) {
      const target = join(temporary, path);
      let source = await readFile(target, "utf8");
      for (const variable of manifest.variables) {
        source = source.replaceAll(`{{${variable}}}`, values[variable]);
      }
      await writeFile(target, source);
    }
    const renderedConfig = await readFile(
      join(temporary, "shipcode.yml"),
      "utf8",
    );
    if (/\{\{[a-z_]+\}\}|\{\s+\{/.test(renderedConfig)) {
      throw new Error(
        `${manifest.slug}: shipcode.yml conserva un placeholder.`,
      );
    }
    const commands = configCommands(renderedConfig);
    await syntaxCheck(manifest.trackSlug, temporary);
    if (commands.build) {
      await execute("sh", ["-c", commands.build], {
        cwd: temporary,
        timeout: 30_000,
      });
    }
    // execFile's asynchronous API does not accept an `input` option. End stdin
    // explicitly so a scaffold blocked on EOF cannot pass by timing out.
    const sampleInput = await firstInput(manifest.challengeSlug);
    await new Promise((resolve, reject) => {
      const child = execFile(
        "sh",
        ["-c", commands.run],
        {
          cwd: temporary,
          timeout: 5_000,
        },
        (error, stdout, stderr) => {
          if (
            error?.code === 1 &&
            !error.killed &&
            stdout === "" &&
            /error:/i.test(stderr) &&
            /implement/i.test(stderr)
          )
            resolve();
          else
            reject(
              error ??
                new Error(
                  `${manifest.slug}: el scaffold debe rechazar la entrada sin resolverla; stdout=${JSON.stringify(stdout)}, stderr=${JSON.stringify(stderr)}`,
                ),
            );
        },
      );
      child.stdin.on("error", (error) => {
        if (error.code !== "EPIPE") reject(error);
      });
      child.stdin.end(sampleInput);
    });
    checked++;
    console.log(`✓ ${manifest.slug}@${manifest.version}`);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (requestedTrack && checked === 0 && skipped === 0) {
  throw new Error(`No hay starters activos para ${requestedTrack}.`);
}
console.log(`✓ ${checked} starter(s) verificados; ${skipped} omitido(s).`);
