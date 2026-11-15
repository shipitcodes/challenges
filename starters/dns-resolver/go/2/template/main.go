// Tu resolvedor DNS. Lee una sesión de comandos por stdin, una línea por
// comando, y escribe los resultados en stdout. Consulta el README y la guía
// de cada etapa para conocer el formato exacto de cada comando.
package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"strings"
)

// session guarda el estado que se conserva entre líneas: rutas, servidores
// raíz, el reloj simulado y la caché. Agrega aquí lo que necesites.
type session struct {
	out *bufio.Writer
}

func (s *session) run(line string) error {
	fields := strings.Fields(line)
	if len(fields) == 0 || strings.HasPrefix(fields[0], "#") {
		return nil
	}
	command, args := fields[0], fields[1:]
	_ = args
	switch command {
	case "header": // etapa 1
		return fmt.Errorf("implementa el comando header (etapa 1)")
	case "query", "route", "ask": // etapa 2
		return fmt.Errorf("implementa el comando %s (etapa 2)", command)
	case "decode": // etapas 3, 4, 5 y 7
		return fmt.Errorf("implementa el comando decode (etapa 3)")
	case "root", "resolve": // etapas 6 y 7
		return fmt.Errorf("implementa el comando %s (etapa 6)", command)
	case "now": // etapa 8
		return fmt.Errorf("implementa el comando now (etapa 8)")
	}
	return fmt.Errorf("comando desconocido: %s", command)
}

func main() {
	out := bufio.NewWriter(os.Stdout)
	s := &session{out: out}
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	for _, line := range strings.Split(string(input), "\n") {
		if err := s.run(line); err != nil {
			// Conserva la salida de las líneas anteriores antes de terminar.
			out.Flush()
			fmt.Fprintf(os.Stderr, "error: %v\n", err)
			os.Exit(1)
		}
	}
	out.Flush()
}
