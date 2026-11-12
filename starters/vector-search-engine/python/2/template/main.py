"""Buscador vectorial: lee una sesión JSON Lines desde stdin.

Cada línea no vacía es un comando; cada comando produce su respuesta en stdout
(una línea, salvo `graph`). Los errores de un comando se responden como
`error <mensaje>` en stdout y la sesión continúa. La guía de cada etapa define
los comandos y el formato exacto.
"""

import sys


def execute(line: str) -> list[str]:
    # Sugerencia: json.loads(line) y despacha según el campo "op".
    del line
    raise NotImplementedError(
        "implementa los comandos de la etapa actual (empieza por upsert, get, delete y stats)"
    )


def main() -> int:
    output: list[str] = []
    failure: Exception | None = None
    try:
        for line in sys.stdin.read().split("\n"):
            if line.strip() == "":
                continue
            output.extend(execute(line))
    except Exception as error:  # Un fallo inesperado detiene la sesión.
        failure = error
    # Escribe lo ya respondido, aun si un fallo inesperado detuvo la sesión.
    sys.stdout.write("".join(f"{item}\n" for item in output))
    if failure is not None:
        print(f"error: {failure}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
