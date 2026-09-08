package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
)

func execute(line string) (string, error) {
	_ = line
	return "", errors.New("implementa la capacidad de la etapa actual")
}

func main() {
	scanner := bufio.NewScanner(os.Stdin)
	for scanner.Scan() {
		if scanner.Text() == "" {
			continue
		}
		response, err := execute(scanner.Text())
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		fmt.Println(response)
	}
	if err := scanner.Err(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}
