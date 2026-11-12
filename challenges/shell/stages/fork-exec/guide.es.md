## fork y exec

Ya tienes un lector que parte cada línea en palabras y un `echo` interno. Ahora tu shell hace lo que define a un shell: ejecutar programas reales. Cada nombre que no sea un comando interno se convierte en un proceso hijo que corre ese programa, y el shell espera a que termine antes de pasar a la siguiente línea.

### Modelo mental: clonar, reemplazar, esperar

Un shell nunca ejecuta un programa dentro de su propio proceso: si lo hiciera, el programa lo reemplazaría y el shell desaparecería. Usa tres operaciones del sistema:

1. [fork](ref:spawn-process "Crea un proceso hijo casi idéntico al padre") crea un hijo que es una copia del shell. En el padre devuelve el PID del hijo; en el hijo devuelve 0.
2. En el hijo, [exec](ref:exec-program "Reemplaza la imagen del proceso por otro programa; si tiene éxito, no regresa") reemplaza esa copia por el programa pedido, con sus argumentos y el entorno.
3. El padre llama a [wait](ref:wait-child "Bloquea hasta que un hijo termina y devuelve su estado") para dormir hasta que el hijo termina.

```mermaid
---
title: Un comando externo, de principio a fin
---
sequenceDiagram
  participant S as Shell
  participant H as Hijo
  S->>H: fork (copia del shell)
  H->>H: exec printf (nueva imagen)
  H-->>S: termina con exit(0)
  S->>S: wait recoge al hijo
  S->>S: lee la siguiente línea
```

Lo que el hijo hereda es justo lo que hace funcionar el resto del proyecto: el directorio de trabajo, los descriptores 0, 1 y 2 (stdin, stdout, stderr) y el entorno.

### El contrato de esta etapa

- Si la primera palabra no es un comando interno, es un programa externo:
  - si contiene `/` (por ejemplo `./args` o `tools/hello`), se ejecuta ese archivo, relativo al directorio actual;
  - si no, se busca en las carpetas de la variable `PATH`. En esta etapa puedes usar la búsqueda que ofrece tu lenguaje (`execvp`, `Command::new("printf")`, `exec.LookPath`, `execvpeZ`); en la etapa de búsqueda en PATH la escribirás tú.
- El hijo recibe como argumentos exactamente las palabras de la línea. `argv[0]` es el nombre tal como se escribió.
- El hijo hereda el directorio, stdin, stdout, stderr y el entorno del shell.
- El shell espera a que el hijo termine antes de ejecutar la línea siguiente.
- Si el programa no existe, el shell sigue escribiendo `NOMBRE: command not found` en stderr y continúa con la siguiente línea.

Ejemplo (las pruebas crean el programa auxiliar `args`, que imprime cada argumento entre corchetes):

```sh
### setup
cat > args <<'EOF'
#!/bin/sh
for a in "$@"; do printf '[%s]\n' "$a"; done
EOF
chmod +x args
### script
./args one   two three
printf %s-%s first second
echo
```

```text
[one]
[two]
[three]
first-second
```

### Dos trampas clásicas

**El orden de la salida.** Tu `echo` y los hijos escriben en el mismo stdout. Si tu lenguaje guarda la salida del shell en un búfer (en C, `printf` con stdout conectado a un archivo o tubería acumula hasta 4 KB), los textos aparecen desordenados. Escribe la salida de `echo` directamente o vacía el búfer antes de crear cada hijo. Además, un búfer sin vaciar en el momento de `fork` se copia al hijo y puede imprimirse dos veces.

**Un exec que falla.** Si `exec` falla en el hijo, ese hijo sigue siendo una copia del shell. Si regresa al bucle principal, ¡tendrás dos shells ejecutando el resto del script! En el hijo, informa el error y termina de inmediato con `_exit(127)` (en C, `_exit` y no `exit`, para no vaciar búferes heredados).

### Herramientas por lenguaje

- C: `fork`, `execve` o `execv`, `waitpid` y `_exit` de `<unistd.h>` y `<sys/wait.h>`. Define `_POSIX_C_SOURCE` (el starter ya lo hace) para compilar con `-std=c17`.
- Rust: `std::process::Command` (`spawn` y `Child::wait`). Rust no expone `fork`; `Command` lo hace por ti y devuelve un error si el programa no existe.
- Go: `syscall.ForkExec` y `syscall.Wait4`, o `os/exec` (`Cmd.Start` y `Cmd.Wait`). Go tampoco expone `fork`.
- Zig: `std.posix.fork`, `std.posix.execveZ` (o `execvpeZ` por ahora) y `std.posix.waitpid`.

Solo se permite la biblioteca estándar. Nunca entregues la línea a otro shell (`sh -c`, `system`, `popen`).

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
echo one
printf two
echo
ls
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `output-order-is-preserved` falla: la salida del shell está en un búfer; escríbela de inmediato o vacíala antes de cada `fork`.
- `after` aparece dos veces: el hijo regresa al bucle después de un `exec` fallido.
- `next` aparece antes que `slow done`: no esperas al hijo antes de leer la siguiente línea.
- `child-does-not-read-the-script` imprime texto del script: el hijo heredó el script como stdin o como descriptor abierto.

### Criterios de aceptación

- Ejecuta un programa del sistema por su nombre.
- El hijo recibe cada palabra como un argumento.
- Un nombre con `/` ejecuta ese archivo directamente.
- Los hijos heredan el directorio de trabajo.
- La salida de `echo` y de los hijos conserva el orden.
- Espera a que el hijo termine antes de seguir.
- Un hijo que lee stdin no consume el script.
- Un `exec` fallido no duplica salida ni comandos.
