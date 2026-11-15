// Servidor compatible con Redis. Este archivo es el punto de entrada de tu
// proyecto; puedes dividirlo en más archivos del paquete main.
//
// El arnés de pruebas lo arranca con las mismas opciones que redis-server:
//
//	.shipcode/app --port 21234 --dir /tmp/shipcode-redis.x/data --dbfilename dump.rdb
//
// Tu servidor debe escuchar en 127.0.0.1:<port>, hablar RESP con cada
// cliente y seguir en marcha hasta que lo detengan. La guía de cada etapa
// describe lo que debe responder.
package main

import (
	"fmt"
	"os"
	"strconv"
)

// config reúne las opciones de línea de comandos.
type config struct {
	port       int
	dir        string // carpeta del snapshot (etapa «Snapshots y reinicio»)
	dbfilename string // nombre del archivo de snapshot
	save       string // reglas «segundos cambios ...» (última etapa)
}

// parseArgs lee pares --opción valor. Los valores por omisión son los de Redis.
func parseArgs(args []string) (config, error) {
	cfg := config{port: 6379, dir: ".", dbfilename: "dump.rdb"}
	for i := 0; i < len(args); i += 2 {
		if i+1 >= len(args) {
			return cfg, fmt.Errorf("falta el valor de %s", args[i])
		}
		name, value := args[i], args[i+1]
		switch name {
		case "--port":
			port, err := strconv.Atoi(value)
			if err != nil || port < 1 || port > 65535 {
				return cfg, fmt.Errorf("puerto inválido: %s", value)
			}
			cfg.port = port
		case "--dir":
			cfg.dir = value
		case "--dbfilename":
			cfg.dbfilename = value
		case "--save":
			cfg.save = value
		default:
			return cfg, fmt.Errorf("opción desconocida: %s", name)
		}
	}
	return cfg, nil
}

func main() {
	cfg, err := parseArgs(os.Args[1:])
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	fmt.Fprintf(os.Stderr, "error: implementa el servidor: escucha en 127.0.0.1:%d y responde a PING (etapa 1)\n", cfg.port)
	os.Exit(1)
}
