"""Modelo falso del arnés de Shipcode. No lo modifiques: las pruebas dependen de él.

Es infraestructura de pruebas, no parte de tu agente. Imita a un proveedor
HTTP sin conocer el protocolo: sirve, en orden, los cuerpos que el escenario
encoló con `model-reply` y guarda cada petición recibida para que
`model-requests` la muestre.

    python3 harness/fake_model.py serve DIR
        Escucha en 127.0.0.1 con un puerto libre y lo escribe en DIR/port.
    python3 harness/fake_model.py requests DIR [messages [N] | tools [NOMBRE]]
        Imprime las peticiones guardadas (formato descrito en el README).
"""

import json
import os
import socketserver
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer


# --- Servidor -----------------------------------------------------------------


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    directory = "."
    counter = 0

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

    def handle_any(self):
        Handler.counter += 1
        n = Handler.counter
        body = self.read_body()
        head = {
            "method": self.command,
            "path": self.path,
            "authorization": self.headers.get("Authorization"),
            "content_type": self.headers.get("Content-Type"),
        }
        base = os.path.join(Handler.directory, "request-%d" % n)
        with open(base + ".body", "wb") as file:
            file.write(body)
        with open(base + ".json", "w", encoding="utf-8") as file:
            json.dump(head, file)
        status_path = os.path.join(Handler.directory, "reply-%d.status" % n)
        if os.path.exists(status_path):
            with open(status_path, encoding="utf-8") as file:
                status = file.read().strip()
            with open(os.path.join(Handler.directory, "reply-%d.body" % n), "rb") as file:
                reply = file.read()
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
        self.send_response(int(status))
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(reply)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(reply)
        self.close_connection = True

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = handle_any


class Server(HTTPServer):
    def server_bind(self):  # evita la búsqueda DNS de HTTPServer.server_bind
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


def serve(directory):
    Handler.directory = directory
    server = Server(("127.0.0.1", 0), Handler)
    temporary = os.path.join(directory, "port.tmp")
    with open(temporary, "w", encoding="utf-8") as file:
        file.write("%d\n" % server.server_address[1])
    os.replace(temporary, os.path.join(directory, "port"))
    server.serve_forever()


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


# --- Vistas de model-requests -------------------------------------------------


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


def view_http(n, head, valid, body):
    lines = ["request %d: %s %s" % (n, head["method"], head["path"])]
    lines.append("  authorization: %s" % (head["authorization"] if head["authorization"] is not None else "(none)"))
    lines.append("  content-type: %s" % (head["content_type"] if head["content_type"] is not None else "(none)"))
    if not valid:
        lines.append("  model: (body is not valid JSON)")
    elif isinstance(body, dict) and "model" in body:
        lines.append("  model: " + canonical(body["model"]))
    else:
        lines.append("  model: (none)")
    return lines


def view_messages(n, valid, body):
    if not valid:
        return ["request %d: body is not valid JSON" % n]
    messages = body.get("messages") if isinstance(body, dict) else None
    if not isinstance(messages, list):
        return ["request %d: no messages array" % n]
    noun = "message" if len(messages) == 1 else "messages"
    return ["request %d: %d %s" % (n, len(messages), noun)] + [
        "  " + project_message(message) for message in messages
    ]


def view_tools(n, valid, body, name):
    if not valid:
        return ["request %d: body is not valid JSON" % n]
    if not isinstance(body, dict) or "tools" not in body:
        return ["request %d: no tools" % n]
    tools = body["tools"]
    if not isinstance(tools, list):
        return ["request %d: tools is not an array" % n]
    names = ", ".join(tool_name(tool) for tool in tools) if tools else "(empty)"
    lines = ["request %d: %s" % (n, names)]
    if name is not None:
        matches = [tool for tool in tools if tool_name(tool) == name]
        lines += ["  " + canonical(tool) for tool in matches] or ["  (no tool named %s)" % name]
    return lines


def requests(directory, args):
    usage = "error: model-requests: uso: model-requests [messages [N] | tools [NOMBRE]]"
    view = args[0] if args else "http"
    if view not in ("http", "messages", "tools") or len(args) > 2 or (view == "http" and len(args) > 1):
        print(usage, file=sys.stderr)
        return 2
    selected = None
    name = None
    if view == "messages" and len(args) == 2:
        if not (args[1].isascii() and args[1].isdigit()) or int(args[1]) < 1:
            print(usage, file=sys.stderr)
            return 2
        selected = int(args[1])
    if view == "tools" and len(args) == 2:
        name = args[1]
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
            valid, body = parse_body(file.read())
        if view == "http":
            lines += view_http(n, head, valid, body)
        elif view == "messages":
            lines += view_messages(n, valid, body)
        else:
            lines += view_tools(n, valid, body, name)
    if not lines:
        lines = ["no requests"]
    sys.stdout.buffer.write("".join(line + "\n" for line in lines).encode("utf-8"))
    return 0


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "serve":
        serve(sys.argv[2])
        return 0
    if len(sys.argv) >= 3 and sys.argv[1] == "requests":
        return requests(sys.argv[2], sys.argv[3:])
    print("error: fake_model: uso: fake_model.py serve DIR | requests DIR [VISTA]", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
