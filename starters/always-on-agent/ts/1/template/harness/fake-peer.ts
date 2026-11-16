// Servidores falsos del arnés de Shipcode. No lo modifiques: las pruebas dependen de él.
//
// Es infraestructura de pruebas, no parte de tu agente. Imita dos servicios
// HTTP sin conocer su protocolo: el modelo (API Chat Completions) y el servicio
// externo que recibe los mensajes y los correos. Cada uno sirve, en orden, las
// respuestas que el escenario encoló y guarda cada petición recibida para
// mostrarla después.
//
//   node harness/fake-peer.ts serve DIR model|service
//       Escucha en 127.0.0.1 con un puerto libre y lo escribe en DIR/port.
//   node harness/fake-peer.ts reply DIR [--hold] [ESTADO|drop] < cuerpo
//       Encola una respuesta (model-reply, service-reply).
//   node harness/fake-peer.ts wait DIR N
//       Espera hasta que llegue la petición N (model-wait).
//   node harness/fake-peer.ts release DIR
//       Libera las respuestas retenidas con --hold (model-release).
//   node harness/fake-peer.ts requests DIR model|service [VISTA]
//       Imprime las peticiones guardadas (formato descrito en el README).
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";

const WAIT_SECONDS = 10;

function writeAtomic(path: string, data: string | Buffer): void {
  writeFileSync(`${path}.tmp`, data);
  renameSync(`${path}.tmp`, path);
}

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// --- Servidor ---------------------------------------------------------------

function serve(directory: string, kind: string): void {
  let received = 0;
  let consumed = 0;
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    let gone = false;
    request.socket.on("close", () => {
      gone = true;
    });
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received += 1;
      const n = received;
      const head = {
        method: request.method,
        path: request.url,
        authorization: request.headers.authorization ?? null,
        content_type: request.headers["content-type"] ?? null,
        idempotency_key: request.headers["idempotency-key"] ?? null,
      };
      const base = join(directory, `request-${n}`);
      writeAtomic(`${base}.body`, Buffer.concat(chunks));
      writeAtomic(`${base}.json`, JSON.stringify(head));
      const k = consumed + 1;
      const statusPath = join(directory, `reply-${k}.status`);
      let status: string;
      let reply: Buffer;
      let hold = false;
      if (existsSync(statusPath)) {
        consumed = k;
        status = readFileSync(statusPath, "utf8").trim();
        reply = readFileSync(join(directory, `reply-${k}.body`));
        hold = existsSync(join(directory, `reply-${k}.hold`));
      } else if (kind === "service") {
        status = "200";
        reply = Buffer.from('{"ok":true}');
      } else {
        process.stderr.write(
          `fake-model: aviso: la petición ${n} no tiene respuesta programada ` +
            "con model-reply; se respondió con estado 500\n",
        );
        status = "500";
        reply = Buffer.from(
          `{"error":{"code":500,"message":"fake model: no scripted reply for request ${n}"}}`,
        );
      }
      const answer = () => {
        if (gone) return;
        if (status === "drop") {
          request.socket.destroy();
          return;
        }
        response.writeHead(Number(status), {
          "Content-Type": "application/json",
          "Content-Length": String(reply.length),
          Connection: "close",
        });
        response.end(reply);
      };
      if (!hold) {
        answer();
        return;
      }
      const release = join(directory, `release-${k}`);
      const timer = setInterval(() => {
        if (gone) clearInterval(timer);
        else if (existsSync(release)) {
          clearInterval(timer);
          answer();
        }
      }, 20);
    });
  });
  server.on("clientError", (_error, socket) => socket.destroy());
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    writeAtomic(join(directory, "port"), `${port}\n`);
  });
}

// --- Ayudantes del escenario ------------------------------------------------

function reply(directory: string, args: string[]): number {
  const name = basename(directory) === "service" ? "service" : "model";
  let hold = false;
  if (args[0] === "--hold" && name === "model") {
    hold = true;
    args = args.slice(1);
  }
  if (args.length > 1) {
    console.error(
      `error: ${name}-reply: uso: ${name}-reply [--hold] [ESTADO|drop] < cuerpo`,
    );
    return 2;
  }
  const status = args[0] ?? "200";
  const valid =
    status === "drop" ||
    (/^[0-9]{3}$/.test(status) && status >= "100" && status <= "599");
  if (!valid) {
    console.error(
      `error: ${name}-reply: estado no válido: ${status} (usa 100-599 o drop)`,
    );
    return 2;
  }
  const body = readFileSync(0);
  let k = 1;
  while (existsSync(join(directory, `reply-${k}.status`))) k++;
  const base = join(directory, `reply-${k}`);
  writeAtomic(`${base}.body`, body);
  if (hold) writeAtomic(`${base}.hold`, "");
  writeAtomic(`${base}.status`, `${status}\n`);
  return 0;
}

function wait(directory: string, args: string[]): number {
  if (args.length !== 1 || !/^[0-9]+$/.test(args[0]) || Number(args[0]) < 1) {
    console.error("error: model-wait: uso: model-wait N");
    return 2;
  }
  const n = Number(args[0]);
  const deadline = Date.now() + WAIT_SECONDS * 1000;
  while (!existsSync(join(directory, `request-${n}.json`))) {
    if (Date.now() > deadline) {
      console.error(
        `error: model-wait: la petición ${n} no llegó en ${WAIT_SECONDS} s`,
      );
      return 1;
    }
    sleep(20);
  }
  return 0;
}

function release(directory: string, args: string[]): number {
  if (args.length > 0) {
    console.error("error: model-release: uso: model-release");
    return 2;
  }
  for (let k = 1; existsSync(join(directory, `reply-${k}.status`)); k++) {
    if (existsSync(join(directory, `reply-${k}.hold`)))
      writeAtomic(join(directory, `release-${k}`), "");
  }
  return 0;
}

// --- Impresión canónica de JSON (idéntica en todos los tracks) --------------

function stringText(value: string): string {
  let out = '"';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const char = value[i];
    if (char === '"') out += '\\"';
    else if (char === "\\") out += "\\\\";
    else if (char === "\b") out += "\\b";
    else if (char === "\f") out += "\\f";
    else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, "0")}`;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += value.slice(i, i + 2);
        i++;
      } else out += `\\u${code.toString(16)}`;
    } else if (code >= 0xdc00 && code <= 0xdfff)
      out += `\\u${code.toString(16)}`;
    else out += char;
  }
  return `${out}"`;
}

function byCodePoint(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// JSON compacto con las claves ordenadas por punto de código.
function canonical(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (value === true) return "true";
  if (value === false) return "false";
  if (typeof value === "number") return JSON.stringify(value);
  if (typeof value === "string") return stringText(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort(byCodePoint)
    .map((key) => `${stringText(key)}:${canonical(object[key])}`)
    .join(",")}}`;
}

// Objeto con claves en el orden dado (para proyecciones legibles).
function ordered(pairs: [string, string][]): string {
  return `{${pairs.map(([key, text]) => `${stringText(key)}:${text}`).join(",")}}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBody(raw: Buffer): { valid: boolean; body: unknown } {
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(raw);
    return { valid: true, body: JSON.parse(text) };
  } catch {
    return { valid: false, body: null };
  }
}

// --- Vistas de model-requests y service-requests ----------------------------

function projectCall(call: unknown): string {
  if (!isObject(call)) return canonical(call);
  const pairs: [string, string][] = [];
  for (const key of ["id", "type"]) {
    if (Object.hasOwn(call, key)) pairs.push([key, canonical(call[key])]);
  }
  if (Object.hasOwn(call, "function")) {
    const fn = call.function;
    if (isObject(fn)) {
      const inner: [string, string][] = [];
      for (const key of ["name", "arguments"]) {
        if (Object.hasOwn(fn, key)) inner.push([key, canonical(fn[key])]);
      }
      pairs.push(["function", ordered(inner)]);
    } else pairs.push(["function", canonical(fn)]);
  }
  return ordered(pairs);
}

function projectMessage(message: unknown): string {
  if (!isObject(message)) return canonical(message);
  if (message.role === "system") return '{"role":"system"}';
  const pairs: [string, string][] = [];
  if (Object.hasOwn(message, "role"))
    pairs.push(["role", canonical(message.role)]);
  if (Object.hasOwn(message, "tool_call_id"))
    pairs.push(["tool_call_id", canonical(message.tool_call_id)]);
  pairs.push(["content", canonical(message.content)]);
  if (Object.hasOwn(message, "tool_calls")) {
    const calls = message.tool_calls;
    pairs.push([
      "tool_calls",
      Array.isArray(calls)
        ? `[${calls.map(projectCall).join(",")}]`
        : canonical(calls),
    ]);
  }
  return ordered(pairs);
}

function toolName(tool: unknown): string {
  if (isObject(tool) && isObject(tool.function)) {
    const name = tool.function.name;
    if (typeof name === "string") return name;
  }
  return "?";
}

type Head = {
  method: string;
  path: string;
  authorization: string | null;
  content_type: string | null;
  idempotency_key: string | null;
};

function viewHttp(n: number, head: Head, valid: boolean, body: unknown) {
  const lines = [`request ${n}: ${head.method} ${head.path}`];
  lines.push(`  authorization: ${head.authorization ?? "(none)"}`);
  lines.push(`  content-type: ${head.content_type ?? "(none)"}`);
  if (!valid) lines.push("  model: (body is not valid JSON)");
  else if (isObject(body) && Object.hasOwn(body, "model"))
    lines.push(`  model: ${canonical(body.model)}`);
  else lines.push("  model: (none)");
  return lines;
}

function messagesOf(n: number, valid: boolean, body: unknown) {
  if (!valid) return { problem: [`request ${n}: body is not valid JSON`] };
  const messages = isObject(body) ? body.messages : undefined;
  if (!Array.isArray(messages))
    return { problem: [`request ${n}: no messages array`] };
  return { messages: messages as unknown[] };
}

function viewMessages(n: number, valid: boolean, body: unknown) {
  const { messages, problem } = messagesOf(n, valid, body);
  if (problem) return problem;
  const noun = messages!.length === 1 ? "message" : "messages";
  return [
    `request ${n}: ${messages!.length} ${noun}`,
    ...messages!.map((message) => `  ${projectMessage(message)}`),
  ];
}

function viewSystem(n: number, valid: boolean, body: unknown) {
  const { messages, problem } = messagesOf(n, valid, body);
  if (problem) return problem;
  const first = messages!.length > 0 ? messages![0] : undefined;
  if (!isObject(first) || first.role !== "system")
    return [`request ${n}: no system message first`];
  if (typeof first.content !== "string")
    return [`request ${n}: system content is not a string`];
  return [
    `request ${n}: system prompt`,
    ...first.content.split("\n").map((line) => (line ? `  ${line}` : "")),
  ];
}

function viewTools(
  n: number,
  valid: boolean,
  body: unknown,
  name: string | undefined,
) {
  if (!valid) return [`request ${n}: body is not valid JSON`];
  if (!isObject(body) || !Object.hasOwn(body, "tools"))
    return [`request ${n}: no tools`];
  const tools = body.tools;
  if (!Array.isArray(tools)) return [`request ${n}: tools is not an array`];
  if (name === undefined) {
    const names = tools.map(toolName).sort(byCodePoint);
    return [`request ${n}: ${names.length > 0 ? names.join(", ") : "(empty)"}`];
  }
  const matches = tools.filter((tool) => toolName(tool) === name);
  if (matches.length === 0) return [`request ${n}: no tool named ${name}`];
  return matches.map((tool) => `request ${n}: ${canonical(tool)}`);
}

function viewService(
  n: number,
  head: Head,
  valid: boolean,
  body: unknown,
  raw: Buffer,
) {
  const lines = [`request ${n}: ${head.method} ${head.path}`];
  lines.push(`  content-type: ${head.content_type ?? "(none)"}`);
  lines.push(`  idempotency-key: ${head.idempotency_key ?? "(none)"}`);
  if (valid) lines.push(`  body: ${canonical(body)}`);
  else if (raw.length > 0) lines.push("  body: (not valid JSON)");
  else lines.push("  body: (empty)");
  return lines;
}

function isCount(text: string | undefined): boolean {
  return text !== undefined && /^[0-9]+$/.test(text) && Number(text) >= 1;
}

function requests(directory: string, kind: string, args: string[]): number {
  let view: string;
  let selected: number | undefined;
  let name: string | undefined;
  if (kind === "service") {
    if (args.length > 1 || (args.length === 1 && !isCount(args[0]))) {
      console.error("error: service-requests: uso: service-requests [N]");
      return 2;
    }
    view = "service";
    if (args.length === 1) selected = Number(args[0]);
  } else {
    view = args[0] ?? "http";
    let ok =
      ["http", "messages", "system", "tools"].includes(view) &&
      args.length <= 2 &&
      !(view === "http" && args.length > 1) &&
      !(view === "system" && args.length !== 2);
    if (ok && (view === "messages" || view === "system") && args.length === 2) {
      if (isCount(args[1])) selected = Number(args[1]);
      else ok = false;
    }
    if (ok && view === "tools" && args.length === 2) name = args[1];
    if (!ok) {
      console.error(
        "error: model-requests: uso: model-requests [messages [N] | system N | tools [NOMBRE]]",
      );
      return 2;
    }
  }
  let total = 0;
  while (existsSync(join(directory, `request-${total + 1}.json`))) total++;
  const numbers =
    selected !== undefined
      ? [selected]
      : Array.from({ length: total }, (_, i) => i + 1);
  const lines: string[] = [];
  for (const n of numbers) {
    if (n > total) {
      lines.push(`request ${n}: not received`);
      continue;
    }
    const base = join(directory, `request-${n}`);
    const head = JSON.parse(readFileSync(`${base}.json`, "utf8")) as Head;
    const raw = readFileSync(`${base}.body`);
    const { valid, body } = parseBody(raw);
    if (view === "http") lines.push(...viewHttp(n, head, valid, body));
    else if (view === "messages") lines.push(...viewMessages(n, valid, body));
    else if (view === "system") lines.push(...viewSystem(n, valid, body));
    else if (view === "tools") lines.push(...viewTools(n, valid, body, name));
    else lines.push(...viewService(n, head, valid, body, raw));
  }
  if (lines.length === 0) lines.push("no requests");
  process.stdout.write(lines.map((line) => `${line}\n`).join(""));
  return 0;
}

const [command, directory, ...rest] = process.argv.slice(2);
if (
  command === "serve" &&
  directory &&
  rest.length === 1 &&
  ["model", "service"].includes(rest[0])
)
  serve(directory, rest[0]);
else if (command === "reply" && directory)
  process.exitCode = reply(directory, rest);
else if (command === "wait" && directory)
  process.exitCode = wait(directory, rest);
else if (command === "release" && directory)
  process.exitCode = release(directory, rest);
else if (
  command === "requests" &&
  directory &&
  ["model", "service"].includes(rest[0])
)
  process.exitCode = requests(directory, rest[0], rest.slice(1));
else {
  console.error(
    "error: fake-peer: uso: fake-peer.ts serve|reply|wait|release|requests DIR ...",
  );
  process.exitCode = 2;
}
