// Tu shell. Lee el README y la guía de la primera etapa antes de empezar.
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>

// Lee el archivo completo y lo devuelve terminado en '\0' (NULL si falla).
// El archivo se cierra antes de ejecutar comandos: los hijos no deben
// heredar su descriptor.
static char *read_file(const char *path) {
    FILE *file = fopen(path, "rb");
    if (!file) return NULL;
    size_t size = 0, capacity = 4096;
    char *text = malloc(capacity);
    size_t n;
    while (text && (n = fread(text + size, 1, capacity - size - 1, file)) > 0) {
        size += n;
        if (capacity - size - 1 == 0) {
            char *bigger = realloc(text, capacity * 2);
            if (!bigger) { free(text); text = NULL; break; }
            text = bigger;
            capacity *= 2;
        }
    }
    fclose(file);
    if (text) text[size] = '\0';
    return text;
}

// Ejecuta el script línea por línea y devuelve el código con el que debe
// terminar el shell (el estado del último comando).
static int run_script(const char *script) {
    (void)script;
    fputs("error: implementa el shell: lee cada línea del script y ejecútala\n", stderr);
    return 1;
}

int main(int argc, char **argv) {
    if (argc > 2) {
        fprintf(stderr, "error: uso: %s [script]\n", argv[0]);
        return 2;
    }
    if (argc == 2) {
        char *script = read_file(argv[1]);
        if (!script) {
            fprintf(stderr, "error: no se pudo leer %s\n", argv[1]);
            return 127;
        }
        int status = run_script(script);
        free(script);
        return status;
    }
    // Sin argumentos: modo manual. Lee comandos de stdin y escribe el prompt
    // "$ " en stderr solo si stdin es una terminal.
    fputs("error: implementa el modo interactivo: lee comandos de stdin\n", stderr);
    return 1;
}
