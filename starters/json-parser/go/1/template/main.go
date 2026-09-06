package main

import (
	"fmt"
	"io"
	"os"
)

func parseJSON(source string) (string, error) {
	return "", fmt.Errorf("implementa parseJSON")
}

func main() {
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	result, err := parseJSON(string(input))
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(result)
}
