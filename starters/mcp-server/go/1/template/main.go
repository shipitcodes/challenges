package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
)

func handleLine(line string) (string, bool, error) {
	_ = line
	return "", false, errors.New("implementa la capacidad de la etapa actual")
}

func main() {
	scanner := bufio.NewScanner(os.Stdin)
	for scanner.Scan() {
		if scanner.Text() == "" {
			continue
		}
		response, write, err := handleLine(scanner.Text())
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		if write {
			fmt.Println(response)
		}
	}
	if err := scanner.Err(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}
