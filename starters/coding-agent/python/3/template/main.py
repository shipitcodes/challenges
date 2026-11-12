"""Punto de entrada de tu agente de código.

Se ejecuta como `agent "<tarea>"`: el arnés de pruebas pone este archivo en el
PATH con ese nombre y lo lanza dentro de un workspace temporal, que es el
directorio actual. Sigue la guía de la etapa en la que estés.

Usa solo la biblioteca estándar de Python (por ejemplo urllib.request, json,
os y sys). No necesitas instalar dependencias.
"""

import sys


def main() -> int:
    task_args = sys.argv[1:]  # argumentos de `agent`
    del task_args
    print("error: implementa el agente siguiendo la guía de la etapa actual", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
