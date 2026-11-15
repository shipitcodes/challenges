"""Arnés de pruebas de Shipcode para dns-resolver. No lo modifiques.

Uso: python3 harness/run.py PROGRAMA [ARGUMENTOS...] < escenario.txt

El escenario llega por stdin. Las líneas que empiezan con `@` describen
servidores DNS falsos; las que empiezan con `#` son comentarios; todas las
demás se reenvían a tu programa por su stdin.

  @server IP        declara un servidor falso con esa dirección IPv4
  @query HEX        regla del último servidor: aplica a un datagrama cuyos
                    bytes, a partir del tercero, son exactamente HEX
  @reply HEX        datagrama que responde la regla; sus dos primeros bytes
                    se sustituyen por los dos primeros bytes de la consulta
  @reply-raw HEX    datagrama que responde la regla, sin cambios

Cada servidor escucha en 127.0.0.1 con un puerto UDP libre. Antes de las
líneas del escenario, tu programa recibe una línea `route IP 127.0.0.1:PUERTO`
por servidor, en el orden en que se declararon. Si un servidor tiene varias
reglas con el mismo HEX, la primera responde a la primera consulta, la
segunda a la segunda, y la última sigue respondiendo después. Una regla sin
`@reply` no responde. Un datagrama sin regla se ignora y se informa en stderr.

El arnés sale con el código de tu programa. Si tu programa no termina en
10 segundos, lo detiene y sale con 1. Con DNS_HARNESS_TRACE=1 informa en
stderr cada datagrama recibido.
"""

import os
import socket
import subprocess
import sys
import threading

DEADLINE_SECONDS = 10


def fail(message, code=2):
    sys.stderr.write(f"error: harness: {message}\n")
    sys.stderr.flush()
    os._exit(code)


def parse_hex(text, number):
    if len(text) % 2 or any(c not in "0123456789abcdefABCDEF" for c in text):
        fail(f"línea {number}: hexadecimal inválido")
    return bytes.fromhex(text)


def parse_ip(text, number):
    parts = text.split(".")
    if len(parts) != 4 or not all(p.isdigit() and len(p) <= 3 and int(p) <= 255 for p in parts):
        fail(f"línea {number}: dirección IPv4 inválida: {text}")
    return text


def parse_scenario(text):
    servers = []  # [(ip, [(query, [(raw, bytes)])])]
    forwarded = []
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    for number, line in enumerate(lines, 1):
        if line.startswith("#"):
            continue
        if not line.startswith("@"):
            forwarded.append(line)
            continue
        parts = line.split()
        directive, args = parts[0], parts[1:]
        if len(args) != 1:
            fail(f"línea {number}: {directive} necesita un argumento")
        if directive == "@server":
            ip = parse_ip(args[0], number)
            if any(existing == ip for existing, _ in servers):
                fail(f"línea {number}: servidor repetido: {ip}")
            servers.append((ip, []))
        elif directive == "@query":
            if not servers:
                fail(f"línea {number}: @query antes de @server")
            servers[-1][1].append((parse_hex(args[0], number), []))
        elif directive in ("@reply", "@reply-raw"):
            if not servers or not servers[-1][1]:
                fail(f"línea {number}: {directive} antes de @query")
            data = parse_hex(args[0], number)
            if directive == "@reply" and len(data) < 2:
                fail(f"línea {number}: @reply necesita al menos 2 bytes")
            servers[-1][1][-1][1].append((directive == "@reply-raw", data))
        else:
            fail(f"línea {number}: directiva desconocida: {directive}")
    return servers, forwarded


def serve(sock, ip, rules, trace):
    used = {}
    while True:
        try:
            data, peer = sock.recvfrom(65535)
        except OSError:
            return
        key = data[2:] if len(data) >= 2 else None
        matching = [i for i, (query, _) in enumerate(rules) if query == key]
        if not matching:
            sys.stderr.write(f"harness: {ip} ignoró una consulta inesperada: {data.hex()}\n")
            sys.stderr.flush()
            continue
        seen = used.get(key, 0)
        used[key] = seen + 1
        index = matching[min(seen, len(matching) - 1)]
        replies = rules[index][1]
        if trace:
            sys.stderr.write(f"harness: {ip} recibió {data.hex()} -> regla {index + 1}, {len(replies)} respuesta(s)\n")
            sys.stderr.flush()
        for raw, reply in replies:
            packet = reply if raw else data[:2] + reply[2:]
            try:
                sock.sendto(packet, peer)
            except OSError:
                pass


def main():
    if len(sys.argv) < 2:
        fail("uso: python3 harness/run.py PROGRAMA [ARGUMENTOS...]")
    try:
        text = sys.stdin.buffer.read().decode("utf-8")
    except UnicodeDecodeError:
        fail("el escenario no es UTF-8")
    servers, forwarded = parse_scenario(text)
    trace = os.environ.get("DNS_HARNESS_TRACE", "") not in ("", "0")
    routes = []
    for ip, rules in servers:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.bind(("127.0.0.1", 0))
        except OSError as error:
            fail(f"no se pudo abrir un puerto UDP en 127.0.0.1: {error}", 1)
        routes.append(f"route {ip} 127.0.0.1:{sock.getsockname()[1]}")
        threading.Thread(target=serve, args=(sock, ip, rules, trace), daemon=True).start()
    stdin = "".join(line + "\n" for line in routes + forwarded).encode("utf-8")
    try:
        child = subprocess.Popen(sys.argv[1:], stdin=subprocess.PIPE)
    except OSError as error:
        fail(f"no se pudo iniciar {sys.argv[1]}: {error}", 1)
    def feed():
        try:
            child.stdin.write(stdin)
            child.stdin.close()
        except OSError:
            pass

    threading.Thread(target=feed, daemon=True).start()
    try:
        code = child.wait(timeout=DEADLINE_SECONDS)
    except subprocess.TimeoutExpired:
        child.kill()
        child.wait()
        fail(f"tu programa no terminó en {DEADLINE_SECONDS} segundos", 1)
    if code < 0:
        fail(f"tu programa terminó por la señal {-code}", 1)
    sys.stdout.flush()
    os._exit(code)


if __name__ == "__main__":
    main()
