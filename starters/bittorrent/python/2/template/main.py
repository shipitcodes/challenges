"""Cliente BitTorrent de Shipcode.

El arnés (harness/run.sh) pone este programa en el PATH como `bt` y lo
ejecuta desde los escenarios de prueba. Cada etapa del proyecto completa uno
de estos comandos; mientras no los implementes, fallan a propósito.

Contrato común: la salida útil va a stdout; ante cualquier error escribe en
stderr un mensaje que empiece con "error:", no escribas nada en stdout y
termina con código 1.
"""

import sys


class BtError(Exception):
    """Error que se informa con "error: ..." y código de salida 1."""


def decode(args):
    """bt decode: lee un valor bencode de stdin e imprime su representación."""
    raise BtError("implementa el comando decode (etapas bencode-scalars y bencode-containers)")


def info(args):
    """bt info ARCHIVO.torrent: imprime los metadatos y el info hash."""
    raise BtError("implementa el comando info (etapa torrent-metadata)")


def peers(args):
    """bt peers ARCHIVO.torrent: consulta al tracker e imprime los pares."""
    raise BtError("implementa el comando peers (etapas tracker-request y compact-peers)")


def handshake(args):
    """bt handshake ARCHIVO.torrent IP:PUERTO: saluda a un par e imprime su peer id."""
    raise BtError("implementa el comando handshake (etapa peer-handshake)")


def piece(args):
    """bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA: descarga y verifica una pieza."""
    raise BtError("implementa el comando piece (etapas message-framing a piece-download)")


def download(args):
    """bt download ARCHIVO.torrent SALIDA: descarga el archivo completo."""
    raise BtError("implementa el comando download (etapas file-assembly a retries-and-integrity)")


COMMANDS = {
    "decode": decode,
    "info": info,
    "peers": peers,
    "handshake": handshake,
    "piece": piece,
    "download": download,
}


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        print("error: uso: bt decode | info | peers | handshake | piece | download", file=sys.stderr)
        sys.exit(1)
    try:
        COMMANDS[sys.argv[1]](sys.argv[2:])
    except BtError as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
