#include <iostream>
#include <iterator>
#include <string>

int main() {
    const std::string input{
        std::istreambuf_iterator<char>{std::cin},
        std::istreambuf_iterator<char>{}
    };
    static_cast<void>(input);
    std::cerr << "error: implementa la capacidad de la etapa actual\n";
    return 1;
}
