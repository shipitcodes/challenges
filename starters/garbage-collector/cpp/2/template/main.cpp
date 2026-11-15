// Gestor de memoria para una VM de juguete.
//
// La entrada estándar trae un programa completo, una instrucción por línea
// (`heap 64`, `new r0 pi`, `walk`, ...). Las guías de cada etapa definen la
// sintaxis, el heap y la salida exacta. Esta plantilla solo lee la entrada.
#include <iostream>
#include <iterator>
#include <string>

int main() {
    const std::string program{
        std::istreambuf_iterator<char>{std::cin},
        std::istreambuf_iterator<char>{}
    };
    // Primero valida el programa completo; después reserva el heap y ejecuta.
    static_cast<void>(program);
    std::cerr << "error: implementa el gestor de memoria (empieza por la etapa heap-allocation)\n";
    return 1;
}
