// mygit: tu propia implementación de Git.
//
// El arnés (harness/run.sh) ejecuta el binario compilado como el comando
// `mygit`, con los argumentos de la línea de comandos en os.Args. Cada etapa
// agrega uno o más subcomandos; la guía de la etapa describe su contrato exacto.
//
// Puedes usar la biblioteca estándar completa: compress/zlib y crypto/sha1
// incluidos.
package main

import (
	"fmt"
	"os"
)

// fail reporta un error con el formato del proyecto y termina con código 1.
func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "error: "+format+"\n", args...)
	os.Exit(1)
}

func main() {
	args := os.Args[1:]
	if len(args) == 0 {
		fail("implementa mygit: falta el comando")
	}
	fail("implementa el comando '%s'", args[0])
}
