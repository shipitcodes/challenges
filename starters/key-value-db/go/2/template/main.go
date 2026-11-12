// Punto de entrada de tu motor clave-valor.
//
// El arnés (harness/run.sh) ejecuta este programa como `kv <dir>`. Cada
// proceso es una sesión: abre (o crea) la base de datos en <dir>, lee
// comandos por stdin, uno por línea, y escribe sus respuestas por stdout.
// Los errores fatales van a stderr con el prefijo `error:` y código 1.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
)

func main() {
	args := os.Args[1:]
	in := bufio.NewReader(os.Stdin)
	out := bufio.NewWriter(os.Stdout)
	err := run(args, in, out)
	out.Flush()
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}

// run atiende una sesión completa con los argumentos de la línea de comandos.
func run(args []string, in *bufio.Reader, out *bufio.Writer) error {
	_, _, _ = args, in, out
	return errors.New("implementa la sesión de comandos de kv (etapa memory-store)")
}
