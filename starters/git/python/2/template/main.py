"""mygit: tu propia implementación de Git.

El arnés (harness/run.sh) ejecuta este archivo como el comando `mygit`, con los
argumentos de la línea de comandos en sys.argv. Cada etapa agrega uno o más
subcomandos; la guía de la etapa describe su contrato exacto.

Puedes usar la biblioteca estándar completa: zlib y hashlib incluidos.
"""

import sys


def fail(message: str) -> None:
    """Reporta un error con el formato del proyecto y termina con código 1."""
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(1)


def main(args: list[str]) -> None:
    if not args:
        fail("implementa mygit: falta el comando")
    command = args[0]
    fail(f"implementa el comando '{command}'")


if __name__ == "__main__":
    main(sys.argv[1:])
