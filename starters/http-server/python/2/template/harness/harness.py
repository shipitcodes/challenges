#!/usr/bin/env python3
"""Arnés de pruebas de Shipcode para http-server. No lo modifiques.

Uso (desde la raíz del proyecto):

    python3 harness/harness.py python3 -u main.py < escenario.txt

Lee un escenario por stdin, crea un directorio temporal con los archivos del
escenario, arranca tu servidor con `--port N --directory DIR` en un puerto
libre de 127.0.0.1, espera a que acepte conexiones y ejecuta los comandos con
un cliente TCP propio. Imprime en stdout una transcripción de lo enviado y lo
recibido. Lo que tu servidor escribe en stdout y stderr se guarda en un archivo
y, al terminar, se copia al stderr del arnés (hasta 64 KiB). El README
documenta el lenguaje de escenarios y el formato de la transcripción. Los
arneses de C, Go, Python y Rust se comportan exactamente igual.
"""

import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time

READ_DEADLINE_MS = 5000
WRITE_DEADLINE_MS = 5000
START_DEADLINE_MS = 10000
STOP_GRACE_MS = 2000
CONNECT_TIMEOUT_MS = 5000
MAX_REPEAT = 1000000
MAX_DATA = 8 * 1024 * 1024
MAX_SLEEP_MS = 10000
MAX_RECV = 16 * 1024 * 1024
MAX_CONNECTIONS = 64
MAX_LOG = 65536


class Failure(Exception):
    """Error del escenario o del servidor: se informa en stderr y se sale con 1."""


def scenario_error(line, detail):
    return Failure("escenario, línea %d: %s" % (line, detail))


# ---------------------------------------------------------------------------
# Lectura del escenario


def tokenize(text, line):
    """Divide una línea en palabras y cadenas. Devuelve (tipo, valor) por token."""
    tokens = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c in (0x20, 0x09):
            i += 1
            continue
        if c == 0x22:
            i += 1
            value = bytearray()
            closed = False
            while i < n:
                c = text[i]
                if c == 0x22:
                    closed = True
                    i += 1
                    break
                if c == 0x5C:
                    if i + 1 >= n:
                        raise scenario_error(line, "escape inválido")
                    e = text[i + 1]
                    if e == 0x6E:
                        value.append(0x0A)
                        i += 2
                    elif e == 0x72:
                        value.append(0x0D)
                        i += 2
                    elif e == 0x74:
                        value.append(0x09)
                        i += 2
                    elif e == 0x5C:
                        value.append(0x5C)
                        i += 2
                    elif e == 0x22:
                        value.append(0x22)
                        i += 2
                    elif e == 0x78:
                        digits = text[i + 2 : i + 4]
                        if len(digits) != 2 or not all(is_hex(d) for d in digits):
                            raise scenario_error(line, "escape inválido")
                        value.append(int(digits.decode("ascii"), 16))
                        i += 4
                    else:
                        raise scenario_error(line, "escape inválido")
                    continue
                value.append(c)
                i += 1
            if not closed:
                raise scenario_error(line, "cadena sin cerrar")
            repeat = 1
            if i < n and text[i] == 0x2A:
                i += 1
                start = i
                while i < n and 0x30 <= text[i] <= 0x39:
                    i += 1
                digits = text[start:i]
                if not digits or len(digits) > 7:
                    raise scenario_error(line, "repetición inválida")
                repeat = int(digits.decode("ascii"))
                if repeat < 1 or repeat > MAX_REPEAT:
                    raise scenario_error(line, "repetición inválida")
            if i < n and text[i] not in (0x20, 0x09):
                raise scenario_error(line, "argumentos inválidos")
            tokens.append(("str", bytes(value), repeat))
            continue
        start = i
        while i < n and text[i] not in (0x20, 0x09, 0x22):
            i += 1
        if i < n and text[i] == 0x22:
            raise scenario_error(line, "argumentos inválidos")
        tokens.append(("word", bytes(text[start:i]), 1))
    return tokens


def is_hex(c):
    return 0x30 <= c <= 0x39 or 0x41 <= c <= 0x46 or 0x61 <= c <= 0x66


def is_name(word):
    if len(word) < 1 or len(word) > 16:
        return False
    if not 0x61 <= word[0] <= 0x7A:
        return False
    return all(0x61 <= c <= 0x7A or 0x30 <= c <= 0x39 for c in word)


def number(word, low, high, line):
    if not word or len(word) > 9 or not all(0x30 <= c <= 0x39 for c in word):
        raise scenario_error(line, "argumentos inválidos")
    value = int(word.decode("ascii"))
    if value < low or value > high:
        raise scenario_error(line, "argumentos inválidos")
    return value


def data_value(tokens, line):
    if not tokens or any(kind != "str" for kind, _, _ in tokens):
        raise scenario_error(line, "argumentos inválidos")
    total = sum(len(value) * repeat for _, value, repeat in tokens)
    if total > MAX_DATA:
        raise scenario_error(line, "argumentos inválidos")
    return b"".join(value * repeat for _, value, repeat in tokens)


def valid_path(path):
    if not path or b"\x00" in path or path.startswith(b"/"):
        return False
    return all(part not in (b"", b".", b"..") for part in path.split(b"/"))


def parse(script):
    commands = []
    for index, raw in enumerate(script.split(b"\n")):
        line = index + 1
        if raw.endswith(b"\r"):
            raw = raw[:-1]
        text = raw.strip(b" \t")
        if not text or text.startswith(b"#"):
            continue
        tokens = tokenize(text, line)
        kind, word, _ = tokens[0]
        if kind != "word":
            raise scenario_error(line, "comando desconocido")
        args = tokens[1:]
        if word in (b"start", b"stop"):
            if args:
                raise scenario_error(line, "argumentos inválidos")
            commands.append((line, word.decode("ascii"), None, None))
        elif word in (b"connect", b"close"):
            if len(args) != 1 or args[0][0] != "word":
                raise scenario_error(line, "argumentos inválidos")
            if not is_name(args[0][1]):
                raise scenario_error(line, "nombre de conexión inválido")
            commands.append((line, word.decode("ascii"), args[0][1], None))
        elif word == b"send":
            if len(args) < 2 or args[0][0] != "word":
                raise scenario_error(line, "argumentos inválidos")
            if not is_name(args[0][1]):
                raise scenario_error(line, "nombre de conexión inválido")
            commands.append((line, "send", args[0][1], data_value(args[1:], line)))
        elif word == b"recv":
            if len(args) != 2 or args[0][0] != "word" or args[1][0] != "word":
                raise scenario_error(line, "argumentos inválidos")
            if not is_name(args[0][1]):
                raise scenario_error(line, "nombre de conexión inválido")
            if args[1][1] == b"eof":
                count = None
            else:
                count = number(args[1][1], 1, MAX_RECV, line)
            commands.append((line, "recv", args[0][1], count))
        elif word == b"sleep":
            if len(args) != 1 or args[0][0] != "word":
                raise scenario_error(line, "argumentos inválidos")
            commands.append((line, "sleep", None, number(args[0][1], 0, MAX_SLEEP_MS, line)))
        elif word == b"file":
            if len(args) < 2:
                raise scenario_error(line, "argumentos inválidos")
            kind, path, repeat = args[0]
            if repeat != 1 or not valid_path(path):
                raise scenario_error(line, "ruta de archivo inválida")
            commands.append((line, "file", path, data_value(args[1:], line)))
        else:
            raise scenario_error(line, "comando desconocido")
    return commands


# ---------------------------------------------------------------------------
# Transcripción


def emit(out, name, arrow, data):
    if not data:
        return
    prefix = name + b" " + arrow + b" "
    current = bytearray()
    for c in data:
        if c == 0x0A:
            current += b"\\n"
            out.write(prefix + current + b"\n")
            current = bytearray()
        elif c == 0x0D:
            current += b"\\r"
        elif c == 0x09:
            current += b"\\t"
        elif c == 0x5C:
            current += b"\\\\"
        elif 0x20 <= c <= 0x7E:
            current.append(c)
        else:
            current += b"\\x%02x" % c
    if current:
        out.write(prefix + current + b"\n")


# ---------------------------------------------------------------------------
# Servidor


def free_port():
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]
    except OSError:
        raise Failure("no se pudo elegir un puerto libre")
    finally:
        probe.close()


def port_taken(port):
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        probe.bind(("127.0.0.1", port))
        return False
    except OSError:
        return True
    finally:
        probe.close()


def describe(code):
    return "señal %d" % -code if code < 0 else "código %d" % code


class Server:
    def __init__(self, command, directory, log):
        self.command = command
        self.directory = directory
        self.log = log
        self.port = None
        self.process = None
        self.starts = 0

    def running(self):
        return self.process is not None

    def spawn(self):
        # La salida del servidor va a un archivo, nunca a las tuberías del
        # arnés: un proceso que sobreviviera no las dejaría abiertas.
        try:
            log = open(self.log, "ab")
        except OSError:
            raise Failure("no se pudo crear el registro del servidor")
        try:
            self.process = subprocess.Popen(
                self.command + ["--port", str(self.port), "--directory", self.directory],
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=log,
                start_new_session=True,
            )
        except OSError:
            self.process = None
            raise Failure("no se pudo iniciar el servidor: comando no encontrado o no ejecutable")
        finally:
            log.close()

    def start(self):
        if self.running():
            raise Failure("el servidor ya está en marcha")
        first = self.port is None
        if first:
            self.port = free_port()
        self.starts += 1
        attempts = 0
        self.spawn()
        deadline = time.monotonic() + START_DEADLINE_MS / 1000
        while True:
            code = self.process.poll()
            if code is not None:
                self.reap_group()
                self.process = None
                if first and attempts < 2 and port_taken(self.port):
                    attempts += 1
                    self.port = free_port()
                    self.spawn()
                    deadline = time.monotonic() + START_DEADLINE_MS / 1000
                    continue
                message = "el servidor terminó (%s) antes de aceptar conexiones en 127.0.0.1:%d" % (
                    describe(code),
                    self.port,
                )
                if self.starts > 1:
                    message += "; si bind falló con «address already in use», activa SO_REUSEADDR antes de bind"
                raise Failure(message)
            try:
                probe = socket.create_connection(("127.0.0.1", self.port), timeout=0.5)
                probe.close()
                return
            except OSError:
                pass
            if time.monotonic() >= deadline:
                raise Failure(
                    "el servidor no aceptó conexiones en 127.0.0.1:%d en %d ms" % (self.port, START_DEADLINE_MS)
                )
            time.sleep(0.02)

    def signal_group(self, number):
        if self.process is None:
            return
        try:
            os.killpg(self.process.pid, number)
        except OSError:
            pass

    def reap_group(self):
        # Termina también los procesos hijos que el servidor haya creado.
        self.signal_group(signal.SIGKILL)

    def check_alive(self):
        if self.process is None:
            return
        code = self.process.poll()
        if code is not None:
            self.reap_group()
            self.process = None
            raise Failure("el servidor terminó inesperadamente (%s)" % describe(code))

    def stop(self):
        if not self.running():
            raise Failure("el servidor no está en marcha")
        self.check_alive()
        self.signal_group(signal.SIGTERM)
        try:
            self.process.wait(timeout=STOP_GRACE_MS / 1000)
        except subprocess.TimeoutExpired:
            self.signal_group(signal.SIGKILL)
            self.process.wait()
        self.reap_group()
        self.process = None

    def kill(self):
        if self.process is not None:
            self.signal_group(signal.SIGKILL)
            try:
                self.process.wait()
            except OSError:
                pass
            self.process = None


# ---------------------------------------------------------------------------
# Conexiones


class Connection:
    def __init__(self, sock):
        self.sock = sock
        self.pending = bytearray()
        self.eof = False


def label(name):
    return name.decode("ascii")


def run(commands, server, out, root):
    connections = {}
    try:
        for line, command, arg, value in commands:
            if command == "file":
                target = os.path.join(server.directory.encode(), arg)
                try:
                    os.makedirs(os.path.dirname(target), exist_ok=True)
                    with open(target, "wb") as handle:
                        handle.write(value)
                except OSError:
                    raise Failure("no se pudo escribir el archivo %s" % arg.decode("utf-8", "replace"))
            elif command == "start":
                server.start()
                out.write(b"server start\n")
            elif command == "stop":
                server.stop()
                out.write(b"server stop\n")
            elif command == "sleep":
                time.sleep(value / 1000)
            elif command == "connect":
                if arg in connections:
                    raise Failure("%s: la conexión ya está abierta" % label(arg))
                if len(connections) >= MAX_CONNECTIONS:
                    raise Failure("%s: demasiadas conexiones abiertas" % label(arg))
                if server.port is None:
                    raise Failure("el servidor no está en marcha")
                try:
                    sock = socket.create_connection(
                        ("127.0.0.1", server.port), timeout=CONNECT_TIMEOUT_MS / 1000
                    )
                except OSError:
                    raise Failure("%s: no se pudo conectar a 127.0.0.1:%d" % (label(arg), server.port))
                sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
                connections[arg] = Connection(sock)
                out.write(arg + b" connect\n")
            elif command == "close":
                conn = connections.pop(arg, None)
                if conn is None:
                    raise Failure("%s: la conexión no está abierta" % label(arg))
                conn.sock.close()
                out.write(arg + b" close\n")
            elif command == "send":
                conn = connections.get(arg)
                if conn is None:
                    raise Failure("%s: la conexión no está abierta" % label(arg))
                emit(out, arg, b">", value)
                conn.sock.settimeout(WRITE_DEADLINE_MS / 1000)
                try:
                    conn.sock.sendall(value)
                except socket.timeout:
                    out.write(arg + b" timeout\n")
                    raise Failure(
                        "%s: se agotó el tiempo de espera (%d ms) al enviar" % (label(arg), WRITE_DEADLINE_MS)
                    )
                except OSError:
                    # El servidor ya cerró: la siguiente lectura lo mostrará como eof.
                    pass
            elif command == "recv":
                conn = connections.get(arg)
                if conn is None:
                    raise Failure("%s: la conexión no está abierta" % label(arg))
                receive(conn, arg, value, out)
        for conn in connections.values():
            conn.sock.close()
        connections.clear()
        server.check_alive()
    finally:
        for conn in connections.values():
            conn.sock.close()


def receive(conn, name, count, out):
    deadline = time.monotonic() + READ_DEADLINE_MS / 1000
    while True:
        if count is not None and len(conn.pending) >= count:
            emit(out, name, b"<", bytes(conn.pending[:count]))
            del conn.pending[:count]
            return
        if conn.eof:
            emit(out, name, b"<", bytes(conn.pending))
            conn.pending.clear()
            out.write(name + b" eof\n")
            return
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            got = len(conn.pending)
            emit(out, name, b"<", bytes(conn.pending))
            conn.pending.clear()
            out.write(name + b" timeout\n")
            if count is None:
                raise Failure(
                    "%s: se agotó el tiempo de espera (%d ms) esperando el cierre de la conexión (llegaron %d bytes)"
                    % (label(name), READ_DEADLINE_MS, got)
                )
            raise Failure(
                "%s: se agotó el tiempo de espera (%d ms): se esperaban %d bytes y llegaron %d"
                % (label(name), READ_DEADLINE_MS, count, got)
            )
        conn.sock.settimeout(remaining)
        try:
            chunk = conn.sock.recv(65536)
        except socket.timeout:
            continue
        except OSError:
            chunk = b""
        if chunk:
            conn.pending += chunk
        else:
            conn.eof = True


def dump_log(path):
    """Copia a stderr lo que escribió el servidor, como máximo MAX_LOG bytes."""
    try:
        with open(path, "rb") as handle:
            data = handle.read(MAX_LOG)
            size = os.fstat(handle.fileno()).st_size
    except OSError:
        return
    err = sys.stderr.buffer
    err.write(data)
    if data and not data.endswith(b"\n"):
        err.write(b"\n")
    if size > MAX_LOG:
        err.write(b"[registro del servidor truncado: se omitieron %d bytes]\n" % (size - MAX_LOG))
    err.flush()


# ---------------------------------------------------------------------------


def main():
    if len(sys.argv) < 2:
        sys.stderr.write("error: uso: harness <comando del servidor> [argumentos...]\n")
        return 2
    command = sys.argv[1:]
    out = sys.stdout.buffer
    try:
        commands = parse(sys.stdin.buffer.read())
    except Failure as failure:
        sys.stderr.write("error: %s\n" % failure)
        return 1
    try:
        root = tempfile.mkdtemp(prefix="shipcode-http.")
        os.mkdir(os.path.join(root, "www"))
    except OSError:
        sys.stderr.write("error: no se pudo crear el directorio temporal\n")
        return 1
    server = Server(command, os.path.join(root, "www"), os.path.join(root, "server.log"))

    def interrupted(number, frame):
        server.kill()
        shutil.rmtree(root, ignore_errors=True)
        os._exit(128 + number)

    for number in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(number, interrupted)

    errors = []
    try:
        run(commands, server, out, root)
    except Failure as failure:
        errors.append(str(failure))
        if server.running():
            try:
                server.check_alive()
            except Failure as extra:
                errors.append(str(extra))
    finally:
        out.flush()
        server.kill()
        dump_log(server.log)
        for message in errors:
            sys.stderr.write("error: %s\n" % message)
        sys.stderr.flush()
        shutil.rmtree(root, ignore_errors=True)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
