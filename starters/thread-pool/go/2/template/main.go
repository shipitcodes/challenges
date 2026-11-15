// Punto de entrada: lee el guion de tareas completo desde stdin, lo valida y
// lo ejecuta sobre tu pool. El contrato exacto está en la guía de cada etapa.
//
// Este archivo es el conductor: interpreta los comandos del guion en orden.
// El pool vive en pool.go y no debería saber nada del formato del guion.
package main

import (
	"errors"
	"fmt"
	"io"
	"os"
)

// run valida todo el guion y, solo si es válido, lo ejecuta e imprime en
// stdout. Si el guion es inválido, devuelve un error "line N: <motivo>" (o
// "empty script") sin haber impreso nada: main lo muestra en stderr como
// "error: ..." y termina con código 1.
func run(script string) error {
	_ = script
	return errors.New("implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)")
}

func main() {
	input, err := io.ReadAll(os.Stdin)
	if err == nil {
		err = run(string(input))
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}
