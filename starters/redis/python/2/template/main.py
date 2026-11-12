"""Servidor compatible con Redis. Punto de entrada de tu proyecto.

El arnés de pruebas lo arranca con las mismas opciones que redis-server:

    python3 main.py --port 21234 --dir /tmp/shipcode-redis.x/data --dbfilename dump.rdb

Tu servidor debe escuchar en 127.0.0.1:<port>, hablar RESP con cada cliente y
seguir en marcha hasta que lo detengan. La guía de cada etapa describe lo que
debe responder. Puedes dividirlo en más módulos junto a este archivo.
"""

import sys


def parse_args(argv):
    """Lee pares --opción valor. Los valores por omisión son los de Redis."""
    config = {
        "port": 6379,
        "dir": ".",  # carpeta del snapshot (etapa «Snapshots y reinicio»)
        "dbfilename": "dump.rdb",  # nombre del archivo de snapshot
        "save": "",  # reglas «segundos cambios ...» (última etapa)
    }
    for index in range(0, len(argv), 2):
        name = argv[index]
        if index + 1 >= len(argv):
            raise ValueError(f"falta el valor de {name}")
        value = argv[index + 1]
        if name == "--port":
            if not value.isdigit() or not 1 <= int(value) <= 65535:
                raise ValueError(f"puerto inválido: {value}")
            config["port"] = int(value)
        elif name in ("--dir", "--dbfilename", "--save"):
            config[name[2:]] = value
        else:
            raise ValueError(f"opción desconocida: {name}")
    return config


def main():
    try:
        config = parse_args(sys.argv[1:])
    except ValueError as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(1)
    print(
        f"error: implementa el servidor: escucha en 127.0.0.1:{config['port']} y responde a PING (etapa 1)",
        file=sys.stderr,
    )
    sys.exit(1)


if __name__ == "__main__":
    main()
