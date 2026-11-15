"""Ayudante del enjambre de pruebas de Shipcode: un tracker HTTP y pares TCP
que siguen un guion de bytes. Lo invoca harness/swarm.sh; no lo modifiques,
las pruebas dependen de su comportamiento exacto.

No conoce BitTorrent: solo compara los bytes que recibe con los del guion y
envía los bytes que el guion indica. El formato del guion está en el README.
"""

import os
import re
import signal
import socket
import sys
import threading
import time

EXPECT_TIMEOUT = 10.0
WAIT_TIMEOUT = 10.0
STOP_GRACE = 2.0
MAX_HEADER = 64 * 1024
SHOWN_EXTRA = 32
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
HEX_RE = re.compile(r"^[0-9a-fA-F]*$")


def fail(message):
    sys.stderr.write("error: swarm: %s\n" % message)
    sys.stderr.flush()
    os._exit(2)


# ---------------------------------------------------------------- guion


def tokenize(text, line):
    tokens = []
    i = 0
    while i < len(text):
        c = text[i]
        if c in " \t\r":
            i += 1
            continue
        if c == "#":
            break
        if c == '"':
            end = text.find('"', i + 1)
            if end < 0:
                fail("línea %d: falta cerrar las comillas" % line)
            tokens.append(text[i : end + 1])
            i = end + 1
            continue
        start = i
        while i < len(text) and text[i] not in " \t\r":
            i += 1
        tokens.append(text[start:i])
    return tokens


def parse_bytes(tokens, line):
    parts = []
    for token in tokens:
        if token.startswith('"'):
            raw = token[1:-1].encode("latin-1")
            if any(b < 0x20 or b > 0x7E for b in raw):
                fail("línea %d: el texto entre comillas solo admite ASCII imprimible" % line)
            parts.append(("literal", raw))
        elif token.startswith("{port:") and token.endswith("}"):
            parts.append(("port", token[6:-1]))
        else:
            if len(token) % 2 != 0:
                fail('línea %d: "%s" no es hexadecimal de bytes completos' % (line, token))
            if not HEX_RE.match(token):
                fail('línea %d: "%s" no es hexadecimal' % (line, token))
            parts.append(("literal", bytes.fromhex(token)))
    return parts


def number(token, line):
    if not re.match(r"^[0-9]+$", token):
        fail('línea %d: "%s" no es un número válido' % (line, token))
    return int(token)


class Step:
    def __init__(self, line, kind):
        self.line = line
        self.kind = kind
        self.parts = None
        self.data = b""
        self.groups = []
        self.path = ""
        self.offset = 0
        self.length = 0
        self.ms = 0
        self.event = ""


class Listener:
    def __init__(self, kind, name, line):
        self.kind = kind
        self.name = name
        self.line = line
        self.replies = []  # [line, status, parts, body]
        self.scripts = [[]] if kind == "tcp" else []
        self.sock = None
        self.port = 0
        self.lock = threading.Lock()
        self.requests = []
        self.statuses = []
        self.accepted = 0
        self.extra = []
        self.conns = []


class Swarm:
    def __init__(self):
        self.listeners = []
        self.by_name = {}
        self.stopping = threading.Event()
        self.closing = threading.Event()
        self.threads = []
        self.threads_lock = threading.Lock()
        self.marks = {}
        self.marks_lock = threading.Lock()

    def mark(self, event):
        with self.marks_lock:
            if event not in self.marks:
                self.marks[event] = threading.Event()
            return self.marks[event]


def parse_config(path):
    try:
        with open(path, "rb") as handle:
            source = handle.read().decode("latin-1")
    except OSError:
        fail("no se pudo leer %s" % path)
    swarm = Swarm()
    current = None
    for index, text in enumerate(source.split("\n")):
        line = index + 1
        tokens = tokenize(text, line)
        if not tokens:
            continue
        keyword, args = tokens[0], tokens[1:]
        if keyword in ("http", "tcp", "closed"):
            if len(args) != 1 or not NAME_RE.match(args[0]):
                fail("línea %d: uso: %s NOMBRE" % (line, keyword))
            if args[0] in swarm.by_name:
                fail("línea %d: el nombre %s está repetido" % (line, args[0]))
            current = Listener(keyword, args[0], line)
            swarm.listeners.append(current)
            swarm.by_name[args[0]] = current
            continue
        if current is None:
            fail("línea %d: declara antes una escucha (http, tcp o closed)" % line)
        if current.kind == "http":
            if keyword != "reply" or len(args) < 1:
                fail("línea %d: una escucha http solo admite: reply ESTADO BYTES..." % line)
            status = number(args[0], line)
            if status < 100 or status > 599:
                fail("línea %d: estado HTTP inválido" % line)
            current.replies.append([line, status, parse_bytes(args[1:], line), b""])
            continue
        if current.kind == "closed":
            fail("línea %d: una escucha closed no admite instrucciones" % line)
        step = Step(line, keyword)
        if keyword in ("expect", "send"):
            if not args:
                fail("línea %d: %s necesita bytes" % (line, keyword))
            step.parts = parse_bytes(args, line)
        elif keyword == "send-file":
            if len(args) != 3:
                fail("línea %d: uso: send-file RUTA DESPLAZAMIENTO LONGITUD" % line)
            step.path, step.offset, step.length = args[0], number(args[1], line), number(args[2], line)
        elif keyword in ("sleep", "quiet"):
            if len(args) != 1:
                fail("línea %d: uso: %s MILISEGUNDOS" % (line, keyword))
            step.ms = number(args[0], line)
        elif keyword in ("mark", "wait"):
            if len(args) != 1 or not NAME_RE.match(args[0]):
                fail("línea %d: uso: %s EVENTO" % (line, keyword))
            step.event = args[0]
        elif keyword == "close":
            if args:
                fail("línea %d: close no admite argumentos" % line)
        elif keyword == "next":
            if args:
                fail("línea %d: next no admite argumentos" % line)
            current.scripts.append([])
            continue
        else:
            fail('línea %d: instrucción desconocida "%s"' % (line, keyword))
        current.scripts[-1].append(step)
    if not swarm.listeners:
        fail("el guion no declara escuchas")
    return swarm


def resolve(swarm, parts, line):
    data = b""
    groups = []
    for kind, value in parts:
        chunk = value
        if kind == "port":
            target = swarm.by_name.get(value)
            if target is None:
                fail("línea %d: no existe la escucha %s" % (line, value))
            chunk = bytes([target.port >> 8 & 0xFF, target.port & 0xFF])
        data += chunk
        groups.append(len(chunk))
    return data, groups


# ---------------------------------------------------------------- servidor


def serve(config_path, directory):
    swarm = parse_config(config_path)
    for listener in swarm.listeners:
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.bind(("127.0.0.1", 0))
            sock.listen(64)
        except OSError as error:
            fail("no se pudo escuchar en 127.0.0.1: %s" % error)
        listener.port = sock.getsockname()[1]
        if listener.kind == "closed":
            sock.close()
        else:
            listener.sock = sock
    for listener in swarm.listeners:
        for reply in listener.replies:
            reply[3], _ = resolve(swarm, reply[2], reply[0])
        for script in listener.scripts:
            for step in script:
                if step.parts is not None:
                    step.data, step.groups = resolve(swarm, step.parts, step.line)
    for listener in swarm.listeners:
        path = os.path.join(directory, "port-" + listener.name)
        try:
            with open(path, "w") as handle:
                handle.write("%d\n" % listener.port)
        except OSError:
            fail("no se pudo escribir %s" % path)
    # El manejador solo cambia una bandera: tomar un candado dentro de una
    # señal puede bloquear el hilo principal si ya lo tenía.
    stop = [False]

    def on_signal(*_):
        stop[0] = True

    signal.signal(signal.SIGTERM, on_signal)
    signal.signal(signal.SIGINT, on_signal)
    try:
        with open(os.path.join(directory, "pid"), "w") as handle:
            handle.write("%d\n" % os.getpid())
    except OSError:
        fail("no se pudo escribir el pid")
    for listener in swarm.listeners:
        if listener.sock is not None:
            listener.sock.settimeout(0.05)
            thread = threading.Thread(target=accept_loop, args=(swarm, listener), daemon=True)
            thread.start()
    try:
        with open(os.path.join(directory, "fifo"), "w") as fifo:
            fifo.write("ready\n")
    except OSError:
        fail("no se pudo abrir el aviso de arranque")
    while not stop[0]:
        time.sleep(0.05)
    shutdown(swarm)
    sys.stdout.write(report(swarm))
    sys.stdout.flush()
    os._exit(0)


def accept_loop(swarm, listener):
    while not swarm.closing.is_set():
        try:
            conn, _ = listener.sock.accept()
        except socket.timeout:
            continue
        except OSError:
            return
        conn.settimeout(None)
        with listener.lock:
            if swarm.closing.is_set() and swarm.stopping.is_set():
                conn.close()
                return
            index = listener.accepted
            listener.accepted += 1
            listener.conns.append(conn)
        target = serve_http if listener.kind == "http" else serve_tcp
        thread = threading.Thread(target=handler, args=(target, swarm, listener, conn, index), daemon=True)
        with swarm.threads_lock:
            swarm.threads.append(thread)
        thread.start()


def handler(target, swarm, listener, conn, index):
    try:
        target(swarm, listener, conn, index)
    finally:
        try:
            conn.close()
        except OSError:
            pass


def join_all(swarm, deadline):
    while True:
        with swarm.threads_lock:
            alive = [t for t in swarm.threads if t.is_alive()]
        if not alive or time.monotonic() >= deadline:
            return not alive
        alive[0].join(max(0.0, min(0.05, deadline - time.monotonic())))


def shutdown(swarm):
    swarm.closing.set()
    time.sleep(0.06)
    for listener in swarm.listeners:
        if listener.sock is not None:
            try:
                listener.sock.close()
            except OSError:
                pass
    if join_all(swarm, time.monotonic() + STOP_GRACE):
        return
    swarm.stopping.set()
    for listener in swarm.listeners:
        with listener.lock:
            for conn in listener.conns:
                try:
                    conn.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
    join_all(swarm, time.monotonic() + STOP_GRACE)


# ---------------------------------------------------------------- HTTP

REASONS = {200: "OK", 400: "Bad Request", 404: "Not Found", 500: "Internal Server Error", 503: "Service Unavailable"}


def serve_http(swarm, listener, conn, index):
    conn.settimeout(EXPECT_TIMEOUT)
    head = b""
    while b"\r\n\r\n" not in head and len(head) < MAX_HEADER:
        try:
            chunk = conn.recv(4096)
        except OSError:
            break
        if not chunk:
            break
        head += chunk
    end = head.find(b"\r\n")
    if end < 0:
        lines = ["http %s: malformed request" % listener.name]
    else:
        lines = describe_request(listener.name, head[:end].decode("latin-1"))
    if index < len(listener.replies):
        status, body = listener.replies[index][1], listener.replies[index][3]
    else:
        prefix = "http %s: " % listener.name
        lines[0] = lines[0].replace(prefix, prefix + "unexpected request: ", 1)
        status, body = 500, b"no scripted reply"
    with listener.lock:
        while len(listener.requests) <= index:
            listener.requests.append(None)
        listener.requests[index] = lines
    header = "HTTP/1.1 %d %s\r\nContent-Type: text/plain\r\nContent-Length: %d\r\nConnection: close\r\n\r\n" % (
        status,
        REASONS.get(status, "Status"),
        len(body),
    )
    try:
        conn.sendall(header.encode("latin-1") + body)
        conn.shutdown(socket.SHUT_WR)
    except OSError:
        return
    conn.settimeout(STOP_GRACE)
    try:
        while conn.recv(4096):
            pass
    except OSError:
        pass


def unhex(c):
    if "0" <= c <= "9":
        return ord(c) - 48
    if "a" <= c <= "f":
        return ord(c) - 87
    if "A" <= c <= "F":
        return ord(c) - 55
    return -1


def percent_decode(text):
    out = bytearray()
    i = 0
    while i < len(text):
        if text[i] == "%" and i + 2 < len(text):
            high, low = unhex(text[i + 1]), unhex(text[i + 2])
            if high >= 0 and low >= 0:
                out.append(high << 4 | low)
                i += 3
                continue
        out.append(ord(text[i]) & 0xFF)
        i += 1
    return bytes(out)


UNRESERVED = set(b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")


def canonical(data):
    return "".join(chr(b) if b in UNRESERVED else "%%%02X" % b for b in data)


def describe_request(name, request_line):
    fields = request_line.split(" ")
    if len(fields) != 3:
        return ["http %s: malformed request" % name]
    method, target = fields[0], fields[1]
    if target.startswith("http://"):
        rest = target[len("http://") :]
        slash = rest.find("/")
        target = rest[slash:] if slash >= 0 else "/"
    path, _, query = target.partition("?")
    lines = ["http %s: %s %s" % (name, method, path)]
    params = []
    for piece in query.split("&"):
        if piece == "":
            continue
        key, has_value, value = piece.partition("=")
        text = canonical(percent_decode(key))
        if has_value:
            text += "=" + canonical(percent_decode(value))
        params.append((canonical(percent_decode(key)), text))
    params.sort(key=lambda item: item[0])
    for _, text in params:
        lines.append("  " + text)
    return lines


# ---------------------------------------------------------------- TCP


def grouped(data, groups):
    fields = []
    offset = 0
    for size in groups:
        if offset >= len(data):
            break
        end = min(offset + size, len(data))
        if end > offset:
            fields.append(data[offset:end].hex())
        offset = end
    if offset < len(data):
        fields.append(data[offset:].hex())
    return " ".join(fields) if fields else "nothing"


def serve_tcp(swarm, listener, conn, index):
    if index >= len(listener.scripts):
        with listener.lock:
            listener.extra.append("unexpected connection")
        return
    status = run_script(swarm, conn, listener.scripts[index])
    with listener.lock:
        while len(listener.statuses) <= index:
            listener.statuses.append("")
        listener.statuses[index] = status


def run_script(swarm, conn, script):
    def interrupted(line):
        return "line %d: interrupted when the swarm stopped" % line

    for step in script:
        if step.kind == "expect":
            got = b""
            timed_out = False
            while len(got) < len(step.data):
                conn.settimeout(EXPECT_TIMEOUT)
                try:
                    chunk = conn.recv(len(step.data) - len(got))
                except socket.timeout:
                    timed_out = True
                    break
                except OSError:
                    break
                if not chunk:
                    break
                got += chunk
            if len(got) < len(step.data):
                if swarm.stopping.is_set():
                    return interrupted(step.line)
                what = "no data for 10 seconds" if timed_out else "connection closed by the client"
                return "line %d: %s (expected %s, received %s)" % (
                    step.line,
                    what,
                    grouped(step.data, step.groups),
                    grouped(got, step.groups),
                )
            if got != step.data:
                return "line %d: expected %s, received %s" % (
                    step.line,
                    grouped(step.data, step.groups),
                    grouped(got, step.groups),
                )
        elif step.kind in ("send", "send-file"):
            data = step.data
            if step.kind == "send-file":
                try:
                    with open(step.path, "rb") as handle:
                        handle.seek(step.offset)
                        data = handle.read(step.length)
                except OSError:
                    return "line %d: cannot read %s" % (step.line, step.path)
                if len(data) != step.length:
                    return "line %d: cannot read %d bytes at %d from %s" % (step.line, step.length, step.offset, step.path)
            conn.settimeout(EXPECT_TIMEOUT)
            try:
                conn.sendall(data)
            except OSError:
                if swarm.stopping.is_set():
                    return interrupted(step.line)
                return "line %d: could not send (connection closed by the client)" % step.line
        elif step.kind == "sleep":
            if swarm.stopping.wait(step.ms / 1000.0):
                return interrupted(step.line)
        elif step.kind == "quiet":
            conn.settimeout(step.ms / 1000.0)
            try:
                chunk = conn.recv(SHOWN_EXTRA)
            except socket.timeout:
                continue
            except OSError:
                chunk = b""
            if chunk:
                return "line %d: expected silence, received %s" % (step.line, chunk.hex())
            if swarm.stopping.is_set():
                return interrupted(step.line)
            return "line %d: connection closed by the client (expected silence)" % step.line
        elif step.kind == "mark":
            swarm.mark(step.event).set()
        elif step.kind == "wait":
            deadline = time.monotonic() + WAIT_TIMEOUT
            event = swarm.mark(step.event)
            while not event.wait(0.02):
                if swarm.stopping.is_set():
                    return interrupted(step.line)
                if time.monotonic() >= deadline:
                    return "line %d: timed out waiting for %s" % (step.line, step.event)
        elif step.kind == "close":
            try:
                conn.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            conn.close()
            return "script complete"
    # Fin del guion: el par sigue conectado hasta que el cliente cierre.
    conn.settimeout(None)
    extra = b""
    total = 0
    while True:
        try:
            chunk = conn.recv(4096)
        except OSError:
            break
        if not chunk:
            break
        total += len(chunk)
        if len(extra) < SHOWN_EXTRA:
            extra += chunk[: SHOWN_EXTRA - len(extra)]
    if total > 0:
        return "extra bytes after the script: %s%s" % (extra.hex(), "..." if total > len(extra) else "")
    return "script complete"


# ---------------------------------------------------------------- informe


def report(swarm):
    out = []
    for listener in swarm.listeners:
        with listener.lock:
            if listener.kind == "http":
                if not listener.requests:
                    out.append("http %s: no request\n" % listener.name)
                for lines in listener.requests:
                    for line in lines or []:
                        out.append(line + "\n")
            elif listener.kind == "tcp":
                for i in range(len(listener.scripts)):
                    label = "tcp " + listener.name
                    if len(listener.scripts) > 1:
                        label += " #%d" % (i + 1)
                    status = "no connection"
                    if i < len(listener.statuses) and listener.statuses[i]:
                        status = listener.statuses[i]
                    elif i < listener.accepted:
                        status = "interrupted when the swarm stopped"
                    out.append("%s: %s\n" % (label, status))
                for extra in listener.extra:
                    out.append("tcp %s: %s\n" % (listener.name, extra))
    return "".join(out)


# ---------------------------------------------------------------- cmp


def compare_files(expected_path, actual_path):
    try:
        with open(expected_path, "rb") as handle:
            expected = handle.read()
    except OSError:
        fail("no se pudo leer %s" % expected_path)
    try:
        with open(actual_path, "rb") as handle:
            actual = handle.read()
    except OSError:
        print("%s: missing" % actual_path)
        return
    for i in range(min(len(expected), len(actual))):
        if expected[i] != actual[i]:
            print("%s: first difference at byte %d" % (actual_path, i))
            return
    if len(actual) != len(expected):
        print("%s: %d bytes, expected %d" % (actual_path, len(actual), len(expected)))
        return
    print("%s: identical (%d bytes)" % (actual_path, len(actual)))


def main():
    if len(sys.argv) == 4 and sys.argv[1] == "serve":
        serve(sys.argv[2], sys.argv[3])
    elif len(sys.argv) == 4 and sys.argv[1] == "cmp":
        compare_files(sys.argv[2], sys.argv[3])
    else:
        fail("uso: swarm-helper serve CONFIG DIR | swarm-helper cmp ESPERADO OBTENIDO")


if __name__ == "__main__":
    main()
