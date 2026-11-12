// mysqlite: un lector de archivos SQLite 3 escrito desde cero.
//
//	mysqlite <archivo-de-base-de-datos> <comando>
//
// <comando> es un solo argumento: un comando con punto (".dbinfo",
// ".page 2", ...) o una sentencia SQL ("SELECT COUNT(*) FROM t").
// La salida va a stdout, una línea por resultado. Ante cualquier error,
// escribe "error: <mensaje>" en stderr, nada en stdout, y termina con 1.
//
// Usa solo la biblioteca estándar. No uses drivers ni bibliotecas de SQLite:
// el objetivo es decodificar tú el formato.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strings"
)

func dbinfo(db []byte) ([]string, error) {
	return nil, errors.New("implementa .dbinfo")
}

func page(db []byte, args []string) ([]string, error) {
	return nil, errors.New("implementa .page")
}

func cells(db []byte, args []string) ([]string, error) {
	return nil, errors.New("implementa .cells")
}

func records(db []byte, args []string) ([]string, error) {
	return nil, errors.New("implementa .records")
}

func tables(db []byte) ([]string, error) {
	return nil, errors.New("implementa .tables")
}

func schema(db []byte) ([]string, error) {
	return nil, errors.New("implementa .schema")
}

func query(db []byte, sql string) ([]string, error) {
	return nil, errors.New("implementa las consultas SQL")
}

func run(args []string) ([]string, error) {
	if len(args) != 2 {
		return nil, errors.New("usage: mysqlite <database-file> <command>")
	}
	path, command := args[0], args[1]
	db, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("cannot open %s", path)
	}
	if !strings.HasPrefix(command, ".") {
		return query(db, command)
	}
	words := strings.Fields(command)
	switch words[0] {
	case ".dbinfo":
		return dbinfo(db)
	case ".page":
		return page(db, words[1:])
	case ".cells":
		return cells(db, words[1:])
	case ".records":
		return records(db, words[1:])
	case ".tables":
		return tables(db)
	case ".schema":
		return schema(db)
	}
	return nil, fmt.Errorf("unknown command: %s", words[0])
}

func main() {
	lines, err := run(os.Args[1:])
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	out := bufio.NewWriter(os.Stdout)
	for _, line := range lines {
		out.WriteString(line)
		out.WriteByte('\n')
	}
	if err := out.Flush(); err != nil {
		os.Exit(1)
	}
}
