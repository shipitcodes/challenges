// Tu servidor HTTP/1.1. Este archivo es tuyo: impleméntalo etapa por etapa.
//
// El arnés lo arranca así (también puedes hacerlo tú para probar con curl):
//
//	./.shipcode/server --port 8080 --directory ./public
//
// Usa solo la biblioteca estándar y sockets (`net`, `bufio`, `os`, `sync`...).
// No uses `net/http` ni bibliotecas HTTP: el objetivo es escribir tú el
// protocolo.
package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	port := flag.Int("port", 0, "puerto TCP en 127.0.0.1")
	directory := flag.String("directory", "", "carpeta que sirve /files/")
	flag.Parse()
	if *port <= 0 || *directory == "" {
		fmt.Fprintln(os.Stderr, "error: uso: server --port N --directory DIR")
		os.Exit(2)
	}
	// Etapa 1: escucha en 127.0.0.1:*port, acepta conexiones en un ciclo y
	// responde a cada petición. Consulta la guía de la etapa.
	fmt.Fprintf(os.Stderr, "error: implementa el servidor HTTP: escucha en 127.0.0.1:%d\n", *port)
	os.Exit(1)
}
