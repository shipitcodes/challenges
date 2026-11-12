"""Parser de JSON: lee un documento por stdin y escribe su forma canónica en stdout."""

import sys
from typing import NoReturn


class JsonError(Exception):
    """Documento inválido. main() lo imprime como `error: <mensaje>` y sale con 1."""


def parse(source: str):
    """Convierte el texto JSON en tus propias estructuras de datos."""
    del source
    raise JsonError("implementa parse")


def canonical(value) -> str:
    """Escribe un valor ya parseado en la forma canónica del proyecto."""
    del value
    raise JsonError("implementa canonical")


def fail(message: str) -> NoReturn:
    sys.stderr.buffer.write(f"error: {message}\n".encode("utf-8"))
    raise SystemExit(1)


def main() -> None:
    data = sys.stdin.buffer.read()
    try:
        source = data.decode("utf-8")
    except UnicodeDecodeError:
        fail("input is not valid UTF-8")
    try:
        output = canonical(parse(source))
    except JsonError as error:
        fail(str(error))
    sys.stdout.buffer.write(output.encode("utf-8") + b"\n")


if __name__ == "__main__":
    main()
