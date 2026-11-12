"""Tu resolvedor DNS.

Lee una sesión de comandos por stdin, una línea por comando, y escribe los
resultados en stdout. Consulta el README y la guía de cada etapa para conocer
el formato exacto de cada comando.
"""

import sys


class Fail(Exception):
    """Error de la sesión: se imprime como `error: ...` y el programa sale con 1."""


class Session:
    """Estado que se conserva entre líneas: rutas, servidores raíz, el reloj
    simulado y la caché. Agrega aquí lo que necesites."""

    def __init__(self, out):
        self.out = out  # lista de líneas de salida

    def run(self, line):
        fields = line.split()
        if not fields or fields[0].startswith("#"):
            return
        command, args = fields[0], fields[1:]
        del args
        if command == "header":  # etapa 1
            raise Fail("implementa el comando header (etapa 1)")
        if command in ("query", "route", "ask"):  # etapa 2
            raise Fail(f"implementa el comando {command} (etapa 2)")
        if command == "decode":  # etapas 3, 4, 5 y 7
            raise Fail("implementa el comando decode (etapa 3)")
        if command in ("root", "resolve"):  # etapas 6 y 7
            raise Fail(f"implementa el comando {command} (etapa 6)")
        if command == "now":  # etapa 8
            raise Fail("implementa el comando now (etapa 8)")
        raise Fail(f"comando desconocido: {command}")


def main():
    out = []
    session = Session(out)
    try:
        for line in sys.stdin.read().split("\n"):
            session.run(line)
    except Fail as error:
        # Conserva la salida de las líneas anteriores antes de terminar.
        sys.stdout.write("".join(text + "\n" for text in out))
        sys.stdout.flush()
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1) from error
    sys.stdout.write("".join(text + "\n" for text in out))


if __name__ == "__main__":
    main()
