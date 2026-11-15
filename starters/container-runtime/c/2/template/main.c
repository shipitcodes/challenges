/*
 * mycontainer: un runtime de contenedores mínimo para Linux.
 *
 * Uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]
 *
 * Las guías de cada etapa definen las opciones, lo que debe ver el proceso
 * dentro del contenedor y los códigos de salida. Los errores del runtime van a
 * stderr con el prefijo "error:" y terminan con código 125; stdout queda solo
 * para la salida del comando del contenedor.
 */
#define _GNU_SOURCE /* clone(2), unshare(2), pivot_root, ... viven tras esta macro */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define USAGE "uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]"

static int run(int argc, char **argv) {
    (void)argc;
    (void)argv;
    fputs("error: implementa `mycontainer run` (empieza por la etapa clone-namespaces)\n", stderr);
    return 1;
}

int main(int argc, char **argv) {
    if (argc < 2) {
        fprintf(stderr, "error: falta el subcomando\n%s\n", USAGE);
        return 125;
    }
    if (strcmp(argv[1], "run") != 0) {
        fprintf(stderr, "error: subcomando desconocido: %s\n%s\n", argv[1], USAGE);
        return 125;
    }
    return run(argc - 2, argv + 2);
}
