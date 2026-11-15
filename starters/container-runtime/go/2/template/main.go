// mycontainer: un runtime de contenedores mínimo para Linux.
//
// Uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]
//
// Las guías de cada etapa definen las opciones, lo que debe ver el proceso
// dentro del contenedor y los códigos de salida. Los errores del runtime van a
// stderr con el prefijo "error:" y terminan con código 125; stdout queda solo
// para la salida del comando del contenedor.
package main

import (
	"fmt"
	"os"
)

const usage = "uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]"

func run(args []string) error {
	_ = args
	return fmt.Errorf("implementa `mycontainer run` (empieza por la etapa clone-namespaces)")
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintf(os.Stderr, "error: falta el subcomando\n%s\n", usage)
		os.Exit(125)
	}
	if os.Args[1] != "run" {
		fmt.Fprintf(os.Stderr, "error: subcomando desconocido: %s\n%s\n", os.Args[1], usage)
		os.Exit(125)
	}
	if err := run(os.Args[2:]); err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}
