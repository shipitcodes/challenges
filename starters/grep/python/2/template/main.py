"""mygrep: tu propia versión de grep.

El arnés (harness/run.sh) ejecuta este archivo con el nombre `mygrep`, con
argumentos, stdin y archivos reales. La guía de cada etapa define el contrato
exacto: qué imprimir en stdout, qué en stderr y con qué código terminar
(0, 1 o 2).
"""

import os
import sys


def main() -> int:
    # Trabaja con bytes: os.fsencode(arg), sys.stdin.buffer, sys.stdout.buffer
    # y open(ruta, "rb"). Lee línea por línea, sin cargar la entrada completa.
    # No uses el módulo re: el motor de patrones es parte del proyecto.
    args = [os.fsencode(arg) for arg in sys.argv[1:]]
    del args
    print("error: implementa mygrep (etapa 1: filtra stdin por el patrón)", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
