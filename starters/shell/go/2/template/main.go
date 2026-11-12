// Tu shell. Lee el README y la guía de la primera etapa antes de empezar.
package main

import (
	"fmt"
	"os"
)

// runScript ejecuta el script línea por línea y devuelve el código con el
// que debe terminar el shell (el estado del último comando).
func runScript(script string) int {
	_ = script
	fmt.Fprintln(os.Stderr, "error: implementa el shell: lee cada línea del script y ejecútala")
	return 1
}

func main() {
	switch len(os.Args) {
	case 2:
		// os.ReadFile cierra el archivo antes de volver: los hijos no lo heredan.
		data, err := os.ReadFile(os.Args[1])
		if err != nil {
			fmt.Fprintf(os.Stderr, "error: no se pudo leer %s: %v\n", os.Args[1], err)
			os.Exit(127)
		}
		os.Exit(runScript(string(data)))
	case 1:
		// Sin argumentos: modo manual. Lee comandos de stdin y escribe el
		// prompt "$ " en stderr solo si stdin es una terminal.
		fmt.Fprintln(os.Stderr, "error: implementa el modo interactivo: lee comandos de stdin")
		os.Exit(1)
	default:
		fmt.Fprintf(os.Stderr, "error: uso: %s [script]\n", os.Args[0])
		os.Exit(2)
	}
}
