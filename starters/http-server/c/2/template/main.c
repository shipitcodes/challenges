/*
 * Tu servidor HTTP/1.1. Este archivo es tuyo: impleméntalo etapa por etapa.
 *
 * El arnés lo arranca así (también puedes hacerlo tú para probar con curl):
 *
 *     ./.shipcode/server --port 8080 --directory ./public
 *
 * Usa solo la biblioteca estándar de C y POSIX (sockets, pthreads, stdio...).
 * No uses bibliotecas HTTP: el objetivo es escribir tú el protocolo. El build
 * ya enlaza pthreads (-pthread) para la etapa de concurrencia.
 */
#define _POSIX_C_SOURCE 200809L

#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    int port;
    const char *directory;
} options;

static int parse_options(int argc, char **argv, options *opts) {
    opts->port = 0;
    opts->directory = NULL;
    for (int i = 1; i < argc; i += 2) {
        if (i + 1 >= argc) return -1;
        if (strcmp(argv[i], "--port") == 0) {
            char *end;
            long value = strtol(argv[i + 1], &end, 10);
            if (*end != '\0' || value <= 0 || value > 65535) return -1;
            opts->port = (int)value;
        } else if (strcmp(argv[i], "--directory") == 0) {
            opts->directory = argv[i + 1];
        } else {
            return -1;
        }
    }
    return opts->port > 0 && opts->directory ? 0 : -1;
}

int main(int argc, char **argv) {
    options opts;
    if (parse_options(argc, argv, &opts) != 0) {
        fputs("error: uso: server --port N --directory DIR\n", stderr);
        return 2;
    }
    /*
     * Escribir en un socket que el cliente ya cerró genera SIGPIPE, que por
     * omisión termina el proceso. Ignorarlo hace que write()/send() devuelvan
     * -1 con errno == EPIPE, como ocurre en Go, Python y Rust.
     */
    signal(SIGPIPE, SIG_IGN);
    /* Etapa 1: escucha en 127.0.0.1:opts.port, acepta conexiones en un ciclo y
     * responde a cada petición. Consulta la guía de la etapa. */
    fprintf(stderr, "error: implementa el servidor HTTP: escucha en 127.0.0.1:%d\n", opts.port);
    return 1;
}
