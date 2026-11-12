// Cliente BitTorrent de Shipcode.
//
// El arnés (harness/run.sh) pone este programa en el PATH como `bt` y lo
// ejecuta desde los escenarios de prueba. Cada etapa del proyecto completa uno
// de estos comandos; mientras no los implementes, fallan a propósito.
//
// Contrato común: la salida útil va a stdout; ante cualquier error escribe en
// stderr un mensaje que empiece con "error:", no escribas nada en stdout y
// termina con código 1.
package main

import (
	"errors"
	"fmt"
	"os"
)

func main() {
	if len(os.Args) < 2 {
		fail(errors.New("uso: bt decode | info | peers | handshake | piece | download"))
	}
	command, args := os.Args[1], os.Args[2:]
	var err error
	switch command {
	case "decode":
		err = decode(args)
	case "info":
		err = info(args)
	case "peers":
		err = peers(args)
	case "handshake":
		err = handshake(args)
	case "piece":
		err = piece(args)
	case "download":
		err = download(args)
	default:
		err = fmt.Errorf("comando desconocido: %s", command)
	}
	if err != nil {
		fail(err)
	}
}

func fail(err error) {
	fmt.Fprintf(os.Stderr, "error: %v\n", err)
	os.Exit(1)
}

// bt decode: lee un valor bencode de stdin e imprime su representación.
func decode(args []string) error {
	return errors.New("implementa el comando decode (etapas bencode-scalars y bencode-containers)")
}

// bt info ARCHIVO.torrent: imprime los metadatos y el info hash.
func info(args []string) error {
	return errors.New("implementa el comando info (etapa torrent-metadata)")
}

// bt peers ARCHIVO.torrent: consulta al tracker e imprime los pares.
func peers(args []string) error {
	return errors.New("implementa el comando peers (etapas tracker-request y compact-peers)")
}

// bt handshake ARCHIVO.torrent IP:PUERTO: saluda a un par e imprime su peer id.
func handshake(args []string) error {
	return errors.New("implementa el comando handshake (etapa peer-handshake)")
}

// bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA: descarga y verifica una pieza.
func piece(args []string) error {
	return errors.New("implementa el comando piece (etapas message-framing a piece-download)")
}

// bt download ARCHIVO.torrent SALIDA: descarga el archivo completo.
func download(args []string) error {
	return errors.New("implementa el comando download (etapas file-assembly a retries-and-integrity)")
}
