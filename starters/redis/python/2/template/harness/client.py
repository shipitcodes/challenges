"""Cliente de pruebas de Shipcode para el proyecto redis.

No lo modifiques: las pruebas dependen de él. Es infraestructura de pruebas,
no parte de tu solución.

Uso: python3 harness/client.py <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>

Lee un escenario por stdin, arranca tu servidor con
--port <libre> --dir <trabajo>/data --dbfilename dump.rdb, abre las conexiones
que pide el escenario y escribe en stdout la transcripción de lo que cada
conexión envió (NOMBRE>) y recibió (NOMBRE<). El formato del escenario y de la
transcripción está en el README y en la guía de la etapa 1. Los tres tracks
(Go, Rust, Python) traen un cliente equivalente.
"""

import os
import random
import socket
import subprocess
import sys
import time

REPLY_TIMEOUT = 3.0
STARTUP_TIMEOUT = 10.0
MAX_LINE = 64 * 1024
INCOMPLETE = -1
INVALID = -2
FIRST_PORT = 20000
PORT_COUNT = 10000
STALE_LOCK = 120.0


class Failure(Exception):
    """Termina con un mensaje en stderr y el código indicado."""

    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


def fail(code, message):
    raise Failure(code, message)


# ------------------------------------------------------------------ escenario


def is_space(byte):
    return byte in (0x20, 0x09)


def trim(line):
    return line.strip(b" \t")


def split_words(line_no, text):
    r"""Separa palabras simples y "entre comillas" con escapes \\ \" \r \n \t \xHH."""
    words, starts = [], []
    i = 0
    while True:
        while i < len(text) and is_space(text[i]):
            i += 1
        if i >= len(text):
            return words, starts
        starts.append(i)
        if text[i] != ord('"'):
            j = i
            while j < len(text) and not is_space(text[j]):
                j += 1
            words.append(bytes(text[i:j]))
            i = j
            continue
        word = bytearray()
        j = i + 1
        closed = False
        while j < len(text):
            c = text[j]
            if c == ord('"'):
                closed = True
                j += 1
                break
            if c != ord("\\"):
                word.append(c)
                j += 1
                continue
            if j + 1 >= len(text):
                break
            escape_char = chr(text[j + 1])
            simple = {"\\": 0x5C, '"': 0x22, "r": 0x0D, "n": 0x0A, "t": 0x09}
            if escape_char in simple:
                word.append(simple[escape_char])
            elif escape_char == "x":
                if j + 3 >= len(text):
                    fail(2, f"error: escenario, línea {line_no}: escape \\x incompleto / incomplete \\x escape")
                digits = text[j + 2 : j + 4].decode("latin-1")
                if any(d not in "0123456789abcdefABCDEF" for d in digits):
                    fail(2, f"error: escenario, línea {line_no}: escape \\x inválido / invalid \\x escape")
                word.append(int(digits, 16))
                j += 2
            else:
                fail(2, f"error: escenario, línea {line_no}: escape desconocido \\{escape_char} / unknown escape")
            j += 2
        if not closed:
            fail(2, f"error: escenario, línea {line_no}: falta cerrar las comillas / unterminated quote")
        if j < len(text) and not is_space(text[j]):
            fail(2, f"error: escenario, línea {line_no}: falta un espacio después de las comillas / missing space after quote")
        words.append(bytes(word))
        i = j


def valid_name(name):
    return 0 < len(name) <= 16 and all(
        0x30 <= c <= 0x39 or 0x41 <= c <= 0x5A or 0x61 <= c <= 0x7A for c in name
    )


def parse_number(line_no, word, low, high):
    text = word.decode("latin-1")
    body = text[1:] if text.startswith(("-", "+")) else text
    if not body or not body.isdigit() or not body.isascii() or not (low <= int(text) <= high):
        fail(2, f'error: escenario, línea {line_no}: número inválido "{text}" / invalid number')
    return int(text)


class Step:
    def __init__(self, line, kind):
        self.line = line
        self.kind = kind
        self.names = []
        self.words = []
        self.text = b""
        self.count = 1
        self.low = 0
        self.high = 0
        self.millis = 0


def parse_scenario(data):
    steps = []
    for index, raw in enumerate(data.split(b"\n")):
        line_no = index + 1
        if raw.endswith(b"\r"):
            raw = raw[:-1]
        line = trim(raw)
        if not line or line[0] == ord("#"):
            continue
        words, starts = split_words(line_no, line)
        first = words[0]

        def rest(at):
            return line[starts[at] :]

        if first.endswith(b":") and line[0] != ord('"'):
            name = first[:-1]
            if not valid_name(name):
                fail(2, f"error: escenario, línea {line_no}: nombre de conexión inválido / invalid connection name")
            if len(words) < 2:
                fail(2, f"error: escenario, línea {line_no}: falta el comando / missing command")
            step = Step(line_no, "command")
            step.names, step.words, step.text = [name.decode()], words[1:], rest(1)
            steps.append(step)
            continue
        keyword = first.decode("latin-1")

        def need_name(at):
            if len(words) <= at or not valid_name(words[at]):
                fail(2, f"error: escenario, línea {line_no}: {keyword} necesita un nombre de conexión / needs a connection name")
            return words[at].decode()

        step = Step(line_no, keyword)
        if keyword == "send":
            step.names = [need_name(1)]
            if len(words) < 3:
                fail(2, f"error: escenario, línea {line_no}: falta el comando / missing command")
            step.words, step.text = words[2:], rest(2)
        elif keyword == "raw":
            step.names = [need_name(1)]
            if len(words) != 3 or line[starts[2]] != ord('"'):
                fail(2, f"error: escenario, línea {line_no}: raw necesita una sola cadena entre comillas / needs one quoted string")
            step.words, step.text = words[2:], rest(2)
        elif keyword == "read":
            step.names = [need_name(1)]
            if len(words) > 3:
                fail(2, f"error: escenario, línea {line_no}: read NOMBRE [N]")
            if len(words) == 3:
                step.count = parse_number(line_no, words[2], 1, 1000)
        elif keyword == "range":
            step.names = [need_name(1)]
            if len(words) < 5:
                fail(2, f"error: escenario, línea {line_no}: range NOMBRE MIN MAX COMANDO...")
            step.low = parse_number(line_no, words[2], -(1 << 62), 1 << 62)
            step.high = parse_number(line_no, words[3], step.low, 1 << 62)
            step.words, step.text = words[4:], rest(4)
        elif keyword in ("connect", "close"):
            step.text = line
            if len(words) < 2:
                fail(2, f"error: escenario, línea {line_no}: {keyword} necesita al menos un nombre / needs a name")
            step.names = [need_name(at) for at in range(1, len(words))]
        elif keyword == "sleep":
            if len(words) != 2:
                fail(2, f"error: escenario, línea {line_no}: sleep MILISEGUNDOS")
            step.text, step.millis = line, parse_number(line_no, words[1], 0, 60000)
        elif keyword == "restart":
            step.text = line
            if (len(words) - 1) % 2 != 0:
                fail(2, f"error: escenario, línea {line_no}: restart [--opción valor]...")
            for at in range(1, len(words), 2):
                if not words[at].startswith(b"--") or words[at] == b"--port":
                    fail(2, f"error: escenario, línea {line_no}: opción de restart inválida / invalid restart option")
            step.words = words[1:]
        else:
            fail(2, f'error: escenario, línea {line_no}: instrucción desconocida "{keyword}" / unknown instruction')
        steps.append(step)
    return steps


# ---------------------------------------------------------------------- RESP


def encode_command(words):
    out = bytearray(b"*%d\r\n" % len(words))
    for word in words:
        out += b"$%d\r\n" % len(word) + word + b"\r\n"
    return bytes(out)


def parse_length(line):
    if not line or len(line) > 20:
        return None
    digits = line[1:] if line[:1] == b"-" else line
    if not digits or any(c < 0x30 or c > 0x39 for c in digits):
        return None
    value = int(line)
    return value if value >= -1 else None


def reply_end(buf, pos):
    """Devuelve dónde termina la respuesta que empieza en pos, o INCOMPLETE/INVALID.

    Solo delimita respuestas; no las interpreta.
    """
    if pos >= len(buf):
        return INCOMPLETE
    newline = buf.find(b"\r\n", pos)
    if newline < 0:
        return INVALID if len(buf) - pos > MAX_LINE else INCOMPLETE
    line = buf[pos + 1 : newline]
    after = newline + 2
    kind = buf[pos]
    if kind in b"+-:":
        return after
    if kind == ord("$"):
        size = parse_length(line)
        if size is None:
            return INVALID
        if size == -1:
            return after
        if len(buf) - after < size + 2:
            return INCOMPLETE
        end = after + size
        if buf[end : end + 2] != b"\r\n":
            return INVALID
        return end + 2
    if kind == ord("*"):
        count = parse_length(line)
        if count is None:
            return INVALID
        for _ in range(count):
            after = reply_end(buf, after)
            if after < 0:
                return after
        return after
    return INVALID


def escape(data):
    r"""Muestra bytes exactos: ASCII imprimible tal cual, \\ \r \n \t y \xHH."""
    out = []
    for b in data:
        if b == 0x5C:
            out.append("\\\\")
        elif b == 0x0D:
            out.append("\\r")
        elif b == 0x0A:
            out.append("\\n")
        elif b == 0x09:
            out.append("\\t")
        elif 0x20 <= b <= 0x7E:
            out.append(chr(b))
        else:
            out.append("\\x%02x" % b)
    return "".join(out)


def integer_reply(reply):
    r"""Reconoce una respuesta :N\r\n y devuelve N (o None)."""
    if len(reply) < 4 or reply[0] != ord(":"):
        return None
    text = reply[1:-2]
    digits = text[1:] if text[:1] == b"-" else text
    if not digits or any(c < 0x30 or c > 0x39 for c in digits):
        return None
    return int(text)


# ------------------------------------------------------------------ servidor


class Server:
    def __init__(self, command, work, ports):
        self.command = command
        self.work = work
        self.ports = ports
        self.lock = None
        self.options = [["--dir", os.path.join(work, "data")], ["--dbfilename", "dump.rdb"]]
        self.process = None
        self.port = 0
        self.starts = 0

    def status(self):
        code = self.process.returncode
        if code is not None and code >= 0:
            return f"código {code} / exit code {code}"
        return "terminado por una señal / killed by a signal"

    def exited(self):
        return self.process is not None and self.process.poll() is not None

    def address(self):
        return ("127.0.0.1", self.port)

    def claim_port(self):
        """Reserva un puerto libre de 127.0.0.1 entre 20000 y 29999, fuera del
        rango efímero. Un archivo por puerto en el registro evita que dos
        pruebas en paralelo usen el mismo puerto."""
        os.makedirs(self.ports, exist_ok=True)
        chooser = random.Random()
        for _ in range(500):
            port = FIRST_PORT + chooser.randrange(PORT_COUNT)
            lock = os.path.join(self.ports, str(port))
            try:
                handle = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o644)
            except FileExistsError:
                try:
                    if time.time() - os.stat(lock).st_mtime > STALE_LOCK:
                        os.remove(lock)
                except OSError:
                    pass
                continue
            os.write(handle, b"%d\n" % os.getpid())
            os.close(handle)
            check = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            try:
                check.bind(("127.0.0.1", port))
            except OSError:
                os.remove(lock)
                continue
            finally:
                check.close()
            self.port, self.lock = port, lock
            with open(os.path.join(self.work, "server.lock"), "w") as record:
                record.write(lock + "\n")
            return
        fail(1, "error: harness: no hay un puerto libre en 127.0.0.1 / no free port")

    def release_port(self):
        if self.lock is not None:
            for path in (self.lock, os.path.join(self.work, "server.lock")):
                try:
                    os.remove(path)
                except OSError:
                    pass
            self.lock = None

    def start(self):
        self.starts += 1
        self.claim_port()
        cwd = os.path.join(self.work, f"run-{self.starts}")
        os.makedirs(cwd, exist_ok=True)
        args = list(self.command) + ["--port", str(self.port)]
        for name, value in self.options:
            args += [name, value]
        try:
            self.process = subprocess.Popen(
                args, cwd=cwd, stdin=subprocess.DEVNULL, stdout=sys.stderr.fileno(), stderr=None
            )
        except OSError as error:
            fail(1, f"error: harness: no se pudo ejecutar el servidor / could not run the server: {error}")
        with open(os.path.join(self.work, "server.pid"), "w") as handle:
            handle.write(f"{self.process.pid}\n")
        deadline = time.monotonic() + STARTUP_TIMEOUT
        while True:
            if self.exited():
                fail(1, f"error: harness: el servidor terminó antes de aceptar conexiones ({self.status()}) / the server exited before accepting connections")
            try:
                socket.create_connection(self.address(), timeout=0.2).close()
                return
            except OSError:
                pass
            if time.monotonic() > deadline:
                fail(1, f"error: harness: el servidor no aceptó conexiones en 127.0.0.1:{self.port} en 10 s / the server did not accept connections")
            time.sleep(0.02)

    def stop(self):
        if self.process is not None:
            if self.process.poll() is None:
                self.process.kill()
            self.process.wait()
            self.process = None
            try:
                os.remove(os.path.join(self.work, "server.pid"))
            except OSError:
                pass
        self.release_port()

    def set_option(self, name, value):
        for option in self.options:
            if option[0] == name:
                option[1] = value
                return
        self.options.append([name, value])


# ---------------------------------------------------------------- conexiones


class Client:
    def __init__(self, server):
        self.server = server
        self.conns = {}
        self.buffers = {}

    def print(self, text):
        sys.stdout.buffer.write(text.encode("latin-1") if isinstance(text, str) else text)
        sys.stdout.buffer.flush()

    def open(self, name):
        if name in self.conns:
            return self.conns[name]
        if self.server.exited():
            fail(1, f"error: harness: el servidor terminó inesperadamente ({self.server.status()}) / the server exited unexpectedly")
        try:
            conn = socket.create_connection(self.server.address(), timeout=2)
        except OSError as error:
            fail(1, f"error: harness: {name} no pudo conectarse al servidor / could not connect: {error}")
        self.conns[name] = conn
        self.buffers[name] = bytearray()
        return conn

    def drop(self, name):
        conn = self.conns.pop(name, None)
        self.buffers.pop(name, None)
        if conn is not None:
            conn.close()

    def send(self, name, data):
        conn = self.open(name)
        try:
            conn.settimeout(REPLY_TIMEOUT)
            conn.sendall(data)
            return True
        except OSError:
            self.print(f"{name}< (closed)\n")
            self.drop(name)
            return False

    def receive(self, name):
        """Lee una respuesta completa. Devuelve None si la conexión se cerró."""
        conn = self.open(name)
        buffer = self.buffers[name]
        deadline = time.monotonic() + REPLY_TIMEOUT
        while True:
            end = reply_end(buffer, 0)
            if end >= 0:
                reply = bytes(buffer[:end])
                del buffer[:end]
                return reply
            if end == INVALID:
                self.print(f"{name}< {escape(buffer)} (invalid reply)\n")
                fail(1, f"error: harness: {name} recibió bytes que no son una respuesta RESP / received bytes that are not a RESP reply")
            remaining = deadline - time.monotonic()
            chunk = None
            if remaining > 0:
                try:
                    conn.settimeout(remaining)
                    chunk = conn.recv(64 * 1024)
                except socket.timeout:
                    remaining = 0
                except OSError:
                    chunk = b""
            if remaining <= 0:
                if buffer:
                    self.print(f"{name}< {escape(buffer)} (timeout)\n")
                else:
                    self.print(f"{name}< (timeout)\n")
                ms = int(REPLY_TIMEOUT * 1000)
                fail(1, f"error: harness: {name} no recibió una respuesta completa en {ms} ms / no complete reply within {ms} ms")
            if chunk:
                buffer += chunk
                continue
            if buffer:
                self.print(f"{name}< {escape(buffer)} (closed)\n")
            else:
                self.print(f"{name}< (closed)\n")
            self.drop(name)
            return None

    def run(self, step):
        kind = step.kind
        if kind in ("command", "send", "raw", "range"):
            name = step.names[0]
            self.print(name.encode() + b"> " + step.text + b"\n")
            data = step.words[0] if kind == "raw" else encode_command(step.words)
            if not self.send(name, data) or kind in ("send", "raw"):
                return
            reply = self.receive(name)
            if reply is None:
                return
            if kind == "range":
                value = integer_reply(reply)
                if value is not None and step.low <= value <= step.high:
                    self.print(f"{name}< (integer in {step.low}..{step.high})\n")
                    return
            self.print(f"{name}< {escape(reply)}\n")
        elif kind == "read":
            for _ in range(step.count):
                reply = self.receive(step.names[0])
                if reply is None:
                    return
                self.print(f"{step.names[0]}< {escape(reply)}\n")
        elif kind == "connect":
            self.print(b"-- " + step.text + b"\n")
            for name in step.names:
                self.open(name)
        elif kind == "close":
            self.print(b"-- " + step.text + b"\n")
            for name in step.names:
                self.drop(name)
        elif kind == "sleep":
            self.print(b"-- " + step.text + b"\n")
            time.sleep(step.millis / 1000)
        elif kind == "restart":
            self.print(b"-- " + step.text + b"\n")
            for name in list(self.conns):
                self.drop(name)
            if self.server.exited():
                fail(1, f"error: harness: el servidor terminó inesperadamente ({self.server.status()}) / the server exited unexpectedly")
            self.server.stop()
            for at in range(0, len(step.words), 2):
                self.server.set_option(os.fsdecode(step.words[at]), os.fsdecode(step.words[at + 1]))
            self.server.start()


def main():
    server = None
    try:
        if len(sys.argv) < 4:
            fail(2, "error: uso / usage: client.py <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>")
        steps = parse_scenario(sys.stdin.buffer.read())
        work = sys.argv[1]
        os.makedirs(os.path.join(work, "data"), exist_ok=True)
        server = Server(sys.argv[3:], work, sys.argv[2])
        server.start()
        client = Client(server)
        for step in steps:
            client.run(step)
        for name in list(client.conns):
            client.drop(name)
        # Margen para detectar un servidor que termina al cerrarse los clientes.
        time.sleep(0.05)
        if server.exited():
            fail(1, f"error: harness: el servidor terminó inesperadamente ({server.status()}) / the server exited unexpectedly")
        server.stop()
    except Failure as failure:
        if server is not None:
            server.stop()
        sys.stdout.flush()
        print(failure.message, file=sys.stderr)
        sys.exit(failure.code)
    except BaseException:
        if server is not None:
            server.stop()
        raise


if __name__ == "__main__":
    main()
