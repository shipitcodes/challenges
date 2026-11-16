"""Punto de entrada de butler, tu agente siempre activo.

Se ejecuta como `butler <orden> [argumentos]`: el arnés de pruebas pone este
archivo en el PATH con ese nombre y lo lanza dentro de un workspace temporal.
Todo el estado vive en el directorio BUTLER_HOME. Sigue la guía de la etapa en
la que estés.

Usa solo la biblioteca estándar de Python (por ejemplo json, os, sys, time y
urllib.request). No necesitas instalar dependencias.
"""

import sys


def main() -> int:
    args = sys.argv[1:]  # por ejemplo ["ingest", "chat", "m1"]
    del args
    print("error: implementa butler siguiendo la guía de la etapa actual", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
