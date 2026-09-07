package main

import (
	"fmt"
	"io"
	"os"
)

func solve(input string) (string, error) {
	_ = input
	return "", fmt.Errorf("implementa la capacidad de la etapa actual")
}

func main() {
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	output, err := solve(string(input))
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(output)
}
