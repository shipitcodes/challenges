// Punto de entrada: lee el guion de tareas completo desde stdin, lo valida y
// lo ejecuta sobre tu pool. El contrato exacto está en la guía de cada etapa.
//
// Este archivo es el conductor: interpreta los comandos del guion en orden.
// El pool vive en pool.hpp y no debería saber nada del formato del guion.
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>

#include "pool.hpp"

// Valida todo el guion y, solo si es válido, lo ejecuta e imprime en stdout.
// Si el guion es inválido, lanza std::invalid_argument("line N: <motivo>")
// (o "empty script") sin haber impreso nada: main lo muestra en stderr como
// "error: ..." y termina con código 1.
static void run(const std::string& script) {
    static_cast<void>(script);
    throw std::invalid_argument(
        "implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)");
}

int main() {
    const std::string input{
        std::istreambuf_iterator<char>{std::cin},
        std::istreambuf_iterator<char>{}
    };
    try {
        run(input);
    } catch (const std::invalid_argument& error) {
        std::cerr << "error: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
