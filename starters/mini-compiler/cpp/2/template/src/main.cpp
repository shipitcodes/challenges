// Punto de entrada del compilador de Mini.
// La primera línea de stdin es el modo (tokens, ast, symbols, types, check,
// bytecode, bytecode -O, run o run -O) y el resto es el código fuente.
#include <iostream>
#include <iterator>
#include <string>

// Lo que produce una ejecución: stdout, stderr y el código de salida.
struct Outcome {
    std::string out;
    std::string err;
    int code = 0;
};

// Compila (y, en los modos run, ejecuta) `source` según `mode`.
static Outcome run(const std::string& mode, const std::string& source) {
    static_cast<void>(source);
    Outcome outcome;
    outcome.err = "error: implementa el modo '" + mode + "' del compilador\n";
    outcome.code = 1;
    return outcome;
}

int main() {
    std::ios::sync_with_stdio(false);
    const std::string input{
        std::istreambuf_iterator<char>{std::cin},
        std::istreambuf_iterator<char>{}
    };
    const auto newline = input.find('\n');
    const std::string mode = newline == std::string::npos ? input : input.substr(0, newline);
    const std::string source = newline == std::string::npos ? std::string{} : input.substr(newline + 1);
    const Outcome outcome = run(mode, source);
    std::cout << outcome.out << std::flush;
    std::cerr << outcome.err << std::flush;
    return outcome.code;
}
