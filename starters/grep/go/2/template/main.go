// mygrep: tu propia versión de grep.
//
// El arnés (harness/run.sh) ejecuta este programa con el nombre `mygrep`,
// con argumentos, stdin y archivos reales. La guía de cada etapa define el
// contrato exacto: qué imprimir en stdout, qué en stderr y con qué código
// terminar (0, 1 o 2).
package main

import (
	"fmt"
	"os"
)

func main() {
	args := os.Args[1:] // opciones, patrón y archivos, tal como los escribió quien te invoca
	_ = args

	// Ideas para empezar:
	//   - lee stdin línea por línea con bufio.Reader, sin cargarlo completo;
	//   - escribe en stdout con un bufio.Writer y vacíalo (Flush) antes de salir;
	//   - termina con os.Exit(0), os.Exit(1) u os.Exit(2).
	// No uses el paquete regexp: el motor de patrones es parte del proyecto.
	fmt.Fprintln(os.Stderr, "error: implementa mygrep (etapa 1: filtra stdin por el patrón)")
	os.Exit(1)
}
