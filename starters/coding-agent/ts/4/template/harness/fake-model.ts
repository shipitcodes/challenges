// Modelo falso del arnés de Shipcode. No lo modifiques: las pruebas dependen de él.
//
// Es infraestructura de pruebas, no parte de tu agente. Imita a un proveedor
// HTTP sin conocer el protocolo: sirve, en orden, los cuerpos que el escenario
// encoló con `model-reply` y guarda cada petición recibida para que
// `model-requests` la muestre.
//
//   node harness/fake-model.ts serve DIR
//       Escucha en 127.0.0.1 con un puerto libre y lo escribe en DIR/port.
//   node harness/fake-model.ts requests DIR [messages [N] | tools [NOMBRE]]
//       Imprime las peticiones guardadas (formato descrito en el README).
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

// --- Servidor ---------------------------------------------------------------

function serve(directory: string): void {
  let counter = 0;
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      counter += 1;
      const n = counter;
      const head = {
        method: request.method,
        path: request.url,
        authorization: request.headers.authorization ?? null,
        content_type: request.headers["content-type"] ?? null,
      };
      const base = join(directory, `request-${n}`);
      writeFileSync(`${base}.body`, Buffer.concat(chunks));
      writeFileSync(`${base}.json`, JSON.stringify(head));
      const statusPath = join(directory, `reply-${n}.status`);
      let status: string;
      let reply: Buffer;
      if (existsSync(statusPath)) {
        status = readFileSync(statusPath, "utf8").trim();
        reply = readFileSync(join(directory, `reply-${n}.body`));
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
    });
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const temporary = join(directory, "port.tmp");
    writeFileSync(temporary, `${port}\n`);
    renameSync(temporary, join(directory, "port"));
  });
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

// --- Vistas de model-requests -----------------------------------------------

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

function viewMessages(n: number, valid: boolean, body: unknown) {
  if (!valid) return [`request ${n}: body is not valid JSON`];
  const messages = isObject(body) ? body.messages : undefined;
  if (!Array.isArray(messages)) return [`request ${n}: no messages array`];
  const noun = messages.length === 1 ? "message" : "messages";
  return [
    `request ${n}: ${messages.length} ${noun}`,
    ...messages.map((message) => `  ${projectMessage(message)}`),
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
  const names = tools.length > 0 ? tools.map(toolName).join(", ") : "(empty)";
  const lines = [`request ${n}: ${names}`];
  if (name !== undefined) {
    const matches = tools.filter((tool) => toolName(tool) === name);
    if (matches.length > 0)
      lines.push(...matches.map((tool) => `  ${canonical(tool)}`));
    else lines.push(`  (no tool named ${name})`);
  }
  return lines;
}

function requests(directory: string, args: string[]): number {
  const usage =
    "error: model-requests: uso: model-requests [messages [N] | tools [NOMBRE]]";
  const view = args[0] ?? "http";
  if (
    !["http", "messages", "tools"].includes(view) ||
    args.length > 2 ||
    (view === "http" && args.length > 1)
  ) {
    console.error(usage);
    return 2;
  }
  let selected: number | undefined;
  let name: string | undefined;
  if (view === "messages" && args.length === 2) {
    if (!/^[0-9]+$/.test(args[1]) || Number(args[1]) < 1) {
      console.error(usage);
      return 2;
    }
    selected = Number(args[1]);
  }
  if (view === "tools" && args.length === 2) name = args[1];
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
    const { valid, body } = parseBody(readFileSync(`${base}.body`));
    if (view === "http") lines.push(...viewHttp(n, head, valid, body));
    else if (view === "messages") lines.push(...viewMessages(n, valid, body));
    else lines.push(...viewTools(n, valid, body, name));
  }
  if (lines.length === 0) lines.push("no requests");
  process.stdout.write(lines.map((line) => `${line}\n`).join(""));
  return 0;
}

const [command, directory, ...rest] = process.argv.slice(2);
if (command === "serve" && directory) serve(directory);
else if (command === "requests" && directory)
  process.exitCode = requests(directory, rest);
else {
  console.error(
    "error: fake-model: uso: fake-model.ts serve DIR | requests DIR [VISTA]",
  );
  process.exitCode = 2;
}
