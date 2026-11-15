// Parser de JSON: lee un documento por stdin y escribe su forma canónica en stdout.
package main

import (
	"io"
	"os"
	"unicode/utf8"
)

// jsonError describe un documento inválido. main lo imprime como
// `error: <mensaje>` y sale con código 1.
type jsonError struct {
	message string
}

func (e *jsonError) Error() string { return e.message }

// parse convierte el texto JSON en tus propias estructuras de datos.
func parse(source string) (any, error) {
	_ = source
	return nil, &jsonError{message: "implementa parse"}
}

// canonical escribe un valor ya parseado en la forma canónica del proyecto.
func canonical(value any) (string, error) {
	_ = value
	return "", &jsonError{message: "implementa canonical"}
}

func fail(message string) {
	os.Stderr.WriteString("error: " + message + "\n")
	os.Exit(1)
}

func main() {
	data, err := io.ReadAll(os.Stdin)
	if err != nil {
		fail(err.Error())
	}
	if !utf8.Valid(data) {
		fail("input is not valid UTF-8")
	}
	value, err := parse(string(data))
	var output string
	if err == nil {
		output, err = canonical(value)
	}
	if err != nil {
		fail(err.Error())
	}
	os.Stdout.WriteString(output + "\n")
}
