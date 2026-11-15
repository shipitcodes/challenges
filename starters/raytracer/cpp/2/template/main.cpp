// Trazador de rayos: lee una escena línea por línea desde stdin.
// Esta plantilla solo resuelve la entrada y salida; cada comando está por
// implementar. Consulta la guía de la etapa para el formato exacto.
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
#include <vector>

// Error de la escena: main() lo imprime como "error: line N: <mensaje>".
struct ScriptError : std::runtime_error {
    using std::runtime_error::runtime_error;
};

// Ejecuta un comando. Añade lo que deba imprimirse a `out`; main() lo escribe
// en stdout solo si toda la entrada es válida.
static void execute(const std::string& command, const std::vector<std::string>& args,
                    std::string& out) {
    static_cast<void>(args);
    static_cast<void>(out);
    throw ScriptError("implementa el comando '" + command + "'");
}

int main() {
    const std::string input{std::istreambuf_iterator<char>{std::cin},
                            std::istreambuf_iterator<char>{}};
    std::string out;
    std::size_t start = 0;
    int number = 0;
    while (start < input.size()) {
        std::size_t end = input.find('\n', start);
        if (end == std::string::npos) end = input.size();
        std::string line = input.substr(start, end - start);
        start = end + 1;
        ++number;
        if (!line.empty() && line.back() == '\r') line.pop_back();

        std::vector<std::string> tokens;
        std::string token;
        for (char c : line) {
            if (c == ' ' || c == '\t') {
                if (!token.empty()) tokens.push_back(token);
                token.clear();
            } else {
                token += c;
            }
        }
        if (!token.empty()) tokens.push_back(token);
        if (tokens.empty() || tokens[0][0] == '#') continue;

        try {
            execute(tokens[0], {tokens.begin() + 1, tokens.end()}, out);
        } catch (const ScriptError& error) {
            std::cerr << "error: line " << number << ": " << error.what() << "\n";
            return 1;
        }
    }
    std::cout << out;
    return 0;
}
