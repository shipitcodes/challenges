// Buscador vectorial: lee una sesión JSON Lines desde stdin.
// Cada línea no vacía es un comando; cada comando produce su respuesta en stdout
// (una línea, salvo `graph`). Los errores de un comando se responden como
// `error <mensaje>` en stdout y la sesión continúa. La guía de cada etapa define
// los comandos y el formato exacto.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strings"
)

func execute(line string) ([]string, error) {
	// Sugerencia: json.Unmarshal en un map[string]any y despacha según "op".
	_ = line
	return nil, errors.New("implementa los comandos de la etapa actual (empieza por upsert, get, delete y stats)")
}

func main() {
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	out := bufio.NewWriter(os.Stdout)
	var failure error
	for failure == nil && scanner.Scan() {
		line := scanner.Text()
		if strings.TrimSpace(line) == "" {
			continue
		}
		lines, err := execute(line)
		if err != nil {
			failure = err
			break
		}
		for _, item := range lines {
			fmt.Fprintln(out, item)
		}
	}
	if failure == nil {
		failure = scanner.Err()
	}
	// Escribe lo ya respondido, aun si un fallo inesperado detuvo la sesión.
	out.Flush()
	if failure != nil {
		fmt.Fprintln(os.Stderr, "error:", failure)
		os.Exit(1)
	}
}
