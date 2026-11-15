"""Tu servidor HTTP/1.1. Este archivo es tuyo: impleméntalo etapa por etapa.

El arnés lo arranca así (también puedes hacerlo tú para probar con curl):

    python3 -u main.py --port 8080 --directory ./public

Usa solo la biblioteca estándar y sockets (`socket`, `threading`, `os`...).
No uses `http.server`, `socketserver` ni bibliotecas HTTP: el objetivo es
escribir tú el protocolo.
"""

import argparse
import sys


def parse_options():
    parser = argparse.ArgumentParser(description="Servidor HTTP/1.1 de Shipcode")
    parser.add_argument("--port", type=int, required=True, help="puerto TCP en 127.0.0.1")
    parser.add_argument("--directory", required=True, help="carpeta que sirve /files/")
    return parser.parse_args()


def main():
    options = parse_options()
    # Etapa 1: escucha en 127.0.0.1:options.port, acepta conexiones en un ciclo
    # y responde a cada petición. Consulta la guía de la etapa.
    print(
        f"error: implementa el servidor HTTP: escucha en 127.0.0.1:{options.port}",
        file=sys.stderr,
    )
    sys.exit(1)


if __name__ == "__main__":
    main()
