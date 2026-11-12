/*
 * Gestor de memoria para una VM de juguete.
 *
 * La entrada estándar trae un programa completo, una instrucción por línea
 * (`heap 64`, `new r0 pi`, `walk`, ...). Las guías de cada etapa definen la
 * sintaxis, el heap y la salida exacta. Esta plantilla solo lee la entrada.
 */
#include <stdio.h>
#include <stdlib.h>

/* Lee toda la entrada estándar en un búfer terminado en '\0'. */
static char *read_all(void) {
    size_t cap = 1 << 16, len = 0, got;
    char *buf = malloc(cap);
    while (buf != NULL && (got = fread(buf + len, 1, cap - len, stdin)) > 0) {
        len += got;
        if (len == cap) {
            char *bigger = realloc(buf, cap * 2);
            if (bigger == NULL) {
                free(buf);
                return NULL;
            }
            buf = bigger;
            cap *= 2;
        }
    }
    if (buf != NULL) buf[len] = '\0';
    return buf;
}

int main(void) {
    char *program = read_all();
    if (program == NULL) {
        fputs("error: line 1: no se pudo leer la entrada\n", stderr);
        return EXIT_FAILURE;
    }
    /* Primero valida el programa completo; después reserva el heap y ejecuta. */
    free(program);
    fputs("error: implementa el gestor de memoria (empieza por la etapa heap-allocation)\n", stderr);
    return EXIT_FAILURE;
}
