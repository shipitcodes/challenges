"""Servidores falsos del arnés de Shipcode. No lo modifiques: las pruebas dependen de él.

Es infraestructura de pruebas, no parte de tu agente. Imita dos servicios HTTP
sin conocer su protocolo: el modelo (API Chat Completions) y el servicio externo
que recibe los mensajes y los correos. Cada uno sirve, en orden, las respuestas
que el escenario encoló y guarda cada petición recibida para mostrarla después.

    python3 harness/fake_peer.py serve DIR model|service
        Escucha en 127.0.0.1 con un puerto libre y lo escribe en DIR/port.
    python3 harness/fake_peer.py reply DIR [--hold] [ESTADO|drop] < cuerpo
        Encola una respuesta (model-reply, service-reply).
    python3 harness/fake_peer.py wait DIR N
        Espera hasta que llegue la petición N (model-wait).
    python3 harness/fake_peer.py release DIR
        Libera las respuestas retenidas con --hold (model-release).
    python3 harness/fake_peer.py requests DIR model|service [VISTA]
        Imprime las peticiones guardadas (formato descrito en el README).
"""

import json
import os
import select
import socket
import socketserver
import sys
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

WAIT_SECONDS = 10


def write_atomic(path, data):
    temporary = path + ".tmp"
    with open(temporary, "wb") as file:
        file.write(data)
    os.replace(temporary, path)


# --- Servidor -----------------------------------------------------------------


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    directory = "."
    kind = "model"
    received = 0
    consumed = 0

    def log_message(self, format, *args):  # silencia el registro por petición
        pass

    def read_body(self):
        if "chunked" in (self.headers.get("Transfer-Encoding") or "").lower():
            chunks = []
            while True:
                size = int(self.rfile.readline().split(b";")[0].strip() or b"0", 16)
                if size == 0:
                    while self.rfile.readline() not in (b"\r\n", b"\n", b""):
                        pass
                    return b"".join(chunks)
                chunks.append(self.rfile.read(size))
                self.rfile.readline()
        length = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(length) if length > 0 else b""

    def client_gone(self):
        try:
            readable, _, _ = select.select([self.connection], [], [], 0)
            if not readable:
                return False
            return self.connection.recv(1, socket.MSG_PEEK) == b""
        except OSError:
            return True

    def handle_any(self):
        Handler.received += 1
        n = Handler.received
        body = self.read_body()
        head = {
            "method": self.command,
            "path": self.path,
            "authorization": self.headers.get("Authorization"),
            "content_type": self.headers.get("Content-Type"),
            "idempotency_key": self.headers.get("Idempotency-Key"),
        }
        base = os.path.join(Handler.directory, "request-%d" % n)
        write_atomic(base + ".body", body)
        write_atomic(base + ".json", json.dumps(head).encode("utf-8"))
        k = Handler.consumed + 1
        status_path = os.path.join(Handler.directory, "reply-%d.status" % k)
        if os.path.exists(status_path):
            Handler.consumed = k
            with open(status_path, encoding="utf-8") as file:
                status = file.read().strip()
            with open(os.path.join(Handler.directory, "reply-%d.body" % k), "rb") as file:
                reply = file.read()
            if os.path.exists(os.path.join(Handler.directory, "reply-%d.hold" % k)):
                release = os.path.join(Handler.directory, "release-%d" % k)
                while not os.path.exists(release):
                    if self.client_gone():
                        self.close_connection = True
                        return
                    time.sleep(0.02)
        elif Handler.kind == "service":
            status = "200"
            reply = b'{"ok":true}'
        else:
            sys.stderr.write(
                "fake-model: aviso: la petición %d no tiene respuesta programada "
                "con model-reply; se respondió con estado 500\n" % n
            )
            sys.stderr.flush()
            status = "500"
            reply = (
                '{"error":{"code":500,"message":"fake model: no scripted reply '
                'for request %d"}}' % n
            ).encode("utf-8")
        if status == "drop":
            self.close_connection = True
            return
        try:
            self.send_response(int(status))
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(reply)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(reply)
        except OSError:
            pass
        self.close_connection = True

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = handle_any


class Server(HTTPServer):
    def server_bind(self):  # evita la búsqueda DNS de HTTPServer.server_bind
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def handle_error(self, request, client_address):  # cliente que se fue
        pass


def serve(directory, kind):
    Handler.directory = directory
    Handler.kind = kind
    server = Server(("127.0.0.1", 0), Handler)
    write_atomic(os.path.join(directory, "port"), b"%d\n" % server.server_address[1])
    server.serve_forever()


# --- Ayudantes del escenario --------------------------------------------------


def reply(directory, args):
    usage = "error: %s-reply: uso: %s-reply [--hold] [ESTADO|drop] < cuerpo"
    name = "service" if os.path.basename(directory) == "service" else "model"
    hold = False
    if args and args[0] == "--hold" and name == "model":
        hold = True
        args = args[1:]
    if len(args) > 1:
        print(usage % (name, name), file=sys.stderr)
        return 2
    status = args[0] if args else "200"
    valid = status == "drop" or (
        len(status) == 3 and status.isascii() and status.isdigit() and "100" <= status <= "599"
    )
    if not valid:
        print("error: %s-reply: estado no válido: %s (usa 100-599 o drop)" % (name, status), file=sys.stderr)
        return 2
    body = sys.stdin.buffer.read()
    k = 1
    while os.path.exists(os.path.join(directory, "reply-%d.status" % k)):
        k += 1
    base = os.path.join(directory, "reply-%d" % k)
    write_atomic(base + ".body", body)
    if hold:
        write_atomic(base + ".hold", b"")
    write_atomic(base + ".status", (status + "\n").encode("ascii"))
    return 0


def wait(directory, args):
    if len(args) != 1 or not (args[0].isascii() and args[0].isdigit()) or int(args[0]) < 1:
        print("error: model-wait: uso: model-wait N", file=sys.stderr)
        return 2
    n = int(args[0])
    deadline = time.time() + WAIT_SECONDS
    while not os.path.exists(os.path.join(directory, "request-%d.json" % n)):
        if time.time() > deadline:
            print("error: model-wait: la petición %d no llegó en %d s" % (n, WAIT_SECONDS), file=sys.stderr)
            return 1
        time.sleep(0.02)
    return 0


def release(directory, args):
    if args:
        print("error: model-release: uso: model-release", file=sys.stderr)
        return 2
    k = 1
    while os.path.exists(os.path.join(directory, "reply-%d.status" % k)):
        if os.path.exists(os.path.join(directory, "reply-%d.hold" % k)):
            write_atomic(os.path.join(directory, "release-%d" % k), b"")
        k += 1
    return 0


# --- Impresión canónica de JSON (idéntica en todos los tracks) ----------------


def number_text(value):
    """Escribe un número como lo haría JSON.stringify de JavaScript."""
    if value != value or value in (float("inf"), float("-inf")):
        return "null"
    if value == 0:
        return "0"
    sign = "-" if value < 0 else ""
    mantissa, _, exponent = repr(abs(value)).partition("e")
    whole, _, fraction = mantissa.partition(".")
    digits = whole + fraction
    point = len(whole) + (int(exponent) if exponent else 0)
    stripped = digits.lstrip("0")
    point -= len(digits) - len(stripped)
    digits = stripped.rstrip("0") or "0"
    size = len(digits)
    if size <= point <= 21:
        text = digits + "0" * (point - size)
    elif 0 < point <= 21:
        text = digits[:point] + "." + digits[point:]
    elif -6 < point <= 0:
        text = "0." + "0" * (-point) + digits
    else:
        power = point - 1
        text = digits[0] + ("." + digits[1:] if size > 1 else "")
        text += "e" + ("+" if power >= 0 else "-") + str(abs(power))
    return sign + text


ESCAPES = {'"': '\\"', "\\": "\\\\", "\b": "\\b", "\f": "\\f", "\n": "\\n", "\r": "\\r", "\t": "\\t"}


def string_text(value):
    out = ['"']
    for char in value:
        code = ord(char)
        if char in ESCAPES:
            out.append(ESCAPES[char])
        elif code < 0x20 or 0xD800 <= code <= 0xDFFF:
            out.append("\\u%04x" % code)
        else:
            out.append(char)
    out.append('"')
    return "".join(out)


def canonical(value):
    """JSON compacto con las claves ordenadas por punto de código."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, float):
        return number_text(value)
    if isinstance(value, str):
        return string_text(value)
    if isinstance(value, list):
        return "[" + ",".join(canonical(item) for item in value) + "]"
    return "{" + ",".join(
        string_text(key) + ":" + canonical(value[key]) for key in sorted(value)
    ) + "}"


def ordered(pairs):
    """Objeto con claves en el orden dado (para proyecciones legibles)."""
    return "{" + ",".join(string_text(key) + ":" + text for key, text in pairs) + "}"


def reject_constant(name):
    raise ValueError(name)


def parse_body(raw):
    try:
        return True, json.loads(
            raw.decode("utf-8"), parse_int=float, parse_constant=reject_constant
        )
    except Exception:
        return False, None


# --- Vistas de model-requests y service-requests ------------------------------


def project_call(call):
    if not isinstance(call, dict):
        return canonical(call)
    pairs = []
    for key in ("id", "type"):
        if key in call:
            pairs.append((key, canonical(call[key])))
    if "function" in call:
        function = call["function"]
        if isinstance(function, dict):
            inner = [(key, canonical(function[key])) for key in ("name", "arguments") if key in function]
            pairs.append(("function", ordered(inner)))
        else:
            pairs.append(("function", canonical(function)))
    return ordered(pairs)


def project_message(message):
    if not isinstance(message, dict):
        return canonical(message)
    if message.get("role") == "system":
        return '{"role":"system"}'
    pairs = []
    if "role" in message:
        pairs.append(("role", canonical(message["role"])))
    if "tool_call_id" in message:
        pairs.append(("tool_call_id", canonical(message["tool_call_id"])))
    pairs.append(("content", canonical(message.get("content"))))
    if "tool_calls" in message:
        calls = message["tool_calls"]
        if isinstance(calls, list):
            pairs.append(("tool_calls", "[" + ",".join(project_call(c) for c in calls) + "]"))
        else:
            pairs.append(("tool_calls", canonical(calls)))
    return ordered(pairs)


def tool_name(tool):
    if isinstance(tool, dict) and isinstance(tool.get("function"), dict):
        name = tool["function"].get("name")
        if isinstance(name, str):
            return name
    return "?"


def text_or_none(value):
    return value if value is not None else "(none)"


def view_http(n, head, valid, body):
    lines = ["request %d: %s %s" % (n, head["method"], head["path"])]
    lines.append("  authorization: %s" % text_or_none(head["authorization"]))
    lines.append("  content-type: %s" % text_or_none(head["content_type"]))
    if not valid:
        lines.append("  model: (body is not valid JSON)")
    elif isinstance(body, dict) and "model" in body:
        lines.append("  model: " + canonical(body["model"]))
    else:
        lines.append("  model: (none)")
    return lines


def messages_of(n, valid, body):
    if not valid:
        return None, ["request %d: body is not valid JSON" % n]
    messages = body.get("messages") if isinstance(body, dict) else None
    if not isinstance(messages, list):
        return None, ["request %d: no messages array" % n]
    return messages, None


def view_messages(n, valid, body):
    messages, problem = messages_of(n, valid, body)
    if problem:
        return problem
    noun = "message" if len(messages) == 1 else "messages"
    return ["request %d: %d %s" % (n, len(messages), noun)] + [
        "  " + project_message(message) for message in messages
    ]


def view_system(n, valid, body):
    messages, problem = messages_of(n, valid, body)
    if problem:
        return problem
    first = messages[0] if messages else None
    if not isinstance(first, dict) or first.get("role") != "system":
        return ["request %d: no system message first" % n]
    content = first.get("content")
    if not isinstance(content, str):
        return ["request %d: system content is not a string" % n]
    return ["request %d: system prompt" % n] + [
        ("  " + line) if line else "" for line in content.split("\n")
    ]


def view_tools(n, valid, body, name):
    if not valid:
        return ["request %d: body is not valid JSON" % n]
    if not isinstance(body, dict) or "tools" not in body:
        return ["request %d: no tools" % n]
    tools = body["tools"]
    if not isinstance(tools, list):
        return ["request %d: tools is not an array" % n]
    if name is None:
        names = sorted(tool_name(tool) for tool in tools)
        return ["request %d: %s" % (n, ", ".join(names) if names else "(empty)")]
    matches = [tool for tool in tools if tool_name(tool) == name]
    if not matches:
        return ["request %d: no tool named %s" % (n, name)]
    return ["request %d: %s" % (n, canonical(tool)) for tool in matches]


def view_service(n, head, valid, body, raw):
    lines = ["request %d: %s %s" % (n, head["method"], head["path"])]
    lines.append("  content-type: %s" % text_or_none(head["content_type"]))
    lines.append("  idempotency-key: %s" % text_or_none(head["idempotency_key"]))
    if valid:
        lines.append("  body: " + canonical(body))
    elif raw:
        lines.append("  body: (not valid JSON)")
    else:
        lines.append("  body: (empty)")
    return lines


def requests(directory, kind, args):
    if kind == "service":
        usage = "error: service-requests: uso: service-requests [N]"
        if len(args) > 1 or (args and not (args[0].isascii() and args[0].isdigit() and int(args[0]) >= 1)):
            print(usage, file=sys.stderr)
            return 2
        view = "service"
        selected = int(args[0]) if args else None
        name = None
    else:
        usage = "error: model-requests: uso: model-requests [messages [N] | system N | tools [NOMBRE]]"
        view = args[0] if args else "http"
        ok = view in ("http", "messages", "system", "tools") and len(args) <= 2
        ok = ok and not (view == "http" and len(args) > 1) and not (view == "system" and len(args) != 2)
        selected = None
        name = None
        if ok and view in ("messages", "system") and len(args) == 2:
            if args[1].isascii() and args[1].isdigit() and int(args[1]) >= 1:
                selected = int(args[1])
            else:
                ok = False
        if ok and view == "tools" and len(args) == 2:
            name = args[1]
        if not ok:
            print(usage, file=sys.stderr)
            return 2
    total = 0
    while os.path.exists(os.path.join(directory, "request-%d.json" % (total + 1))):
        total += 1
    lines = []
    numbers = [selected] if selected is not None else range(1, total + 1)
    for n in numbers:
        if n > total:
            lines.append("request %d: not received" % n)
            continue
        base = os.path.join(directory, "request-%d" % n)
        with open(base + ".json", encoding="utf-8") as file:
            head = json.load(file)
        with open(base + ".body", "rb") as file:
            raw = file.read()
        valid, body = parse_body(raw)
        if view == "http":
            lines += view_http(n, head, valid, body)
        elif view == "messages":
            lines += view_messages(n, valid, body)
        elif view == "system":
            lines += view_system(n, valid, body)
        elif view == "tools":
            lines += view_tools(n, valid, body, name)
        else:
            lines += view_service(n, head, valid, body, raw)
    if not lines:
        lines = ["no requests"]
    sys.stdout.buffer.write("".join(line + "\n" for line in lines).encode("utf-8"))
    return 0


def main():
    args = sys.argv[1:]
    if len(args) == 3 and args[0] == "serve" and args[2] in ("model", "service"):
        serve(args[1], args[2])
        return 0
    if len(args) >= 2 and args[0] == "reply":
        return reply(args[1], args[2:])
    if len(args) >= 2 and args[0] == "wait":
        return wait(args[1], args[2:])
    if len(args) >= 2 and args[0] == "release":
        return release(args[1], args[2:])
    if len(args) >= 3 and args[0] == "requests" and args[2] in ("model", "service"):
        return requests(args[1], args[2], args[3:])
    print("error: fake_peer: uso: fake_peer.py serve|reply|wait|release|requests DIR ...", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
