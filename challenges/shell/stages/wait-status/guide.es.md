## Esperar y propagar el estado

Tu shell ya lanza programas y espera a cada uno. Pero esperar no es solo dormir: `wait` devuelve un **estado** que dice cómo terminó el hijo. En esta etapa lo decodificas, lo guardas como "el último estado", lo expones con `$?` y lo usas como código de salida del shell. Es la base de todo lo que hace un script para saber si algo salió bien.

### Modelo mental: un entero con dos significados

El estado que entrega `wait` no es directamente el código de salida. Hay que [decodificarlo](ref:decode-status "Macros y métodos que separan una salida normal de una muerte por señal"):

- si el hijo **terminó normalmente** (`exit(n)` o regresó de `main`), su código es `n`, entre 0 y 255;
- si **lo mató una señal** número `N` (por ejemplo `SIGTERM` = 15 o `SIGKILL` = 9, ver [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html "Lista de señales y sus números en Linux")), el shell usa la convención

$$
\text{estado} = 128 + N
$$

Así, un hijo matado por `SIGTERM` deja el estado 143 y uno matado por `SIGKILL`, 137.

### El contrato de esta etapa

- El shell guarda el estado del último comando ejecutado:
  - programa externo: su estado decodificado como arriba;
  - `echo` (y los demás comandos internos que vendrán): 0 si tuvo éxito;
  - comando no encontrado: 127, además del mensaje `NOMBRE: command not found`.
- Las líneas vacías y los comentarios no cambian el último estado.
- `$?` se expande al último estado en decimal, en cualquier lugar de una palabra: `echo status=$?.` imprime `status=3.` si el último comando terminó con 3. La expansión ocurre al procesar la línea, antes de ejecutar el comando.
- Al llegar al final del script, el shell termina con el último estado como código de salida.
- Por ahora, un `$` seguido de cualquier otra cosa puede tratarse como un carácter normal: las pruebas de esta etapa solo usan `$?`.

Ejemplo (`code N` es un auxiliar de las pruebas que termina con `exit N`; `killself SEÑAL` se manda esa señal a sí mismo):

```sh
### setup
cat > code <<'EOF'
#!/bin/sh
exit "$1"
EOF
chmod +x code
### script
false
echo $?
./code 7
echo status=$?.
./code 5
```

```text
1
status=7.
```

El código de salida del shell es 5.

### Cómo implementarlo

1. Guarda una variable `last_status` en el estado del shell, inicialmente 0.
2. Después de cada `wait`, decodifica el estado del hijo y actualiza `last_status`. Haz lo mismo con `echo` y con el error de comando no encontrado.
3. Al leer una palabra, cuando encuentres `$` seguido de `?`, agrega el texto de `last_status` a la palabra en lugar de esos dos caracteres.
4. Al final del script, sal con `last_status`.

Pistas por lenguaje: en C usa `WIFEXITED`, `WEXITSTATUS`, `WIFSIGNALED` y `WTERMSIG`. En Rust, `ExitStatus::code()` devuelve `None` cuando hubo señal; entonces usa `ExitStatusExt::signal()`. En Go, `syscall.WaitStatus` tiene `Exited`, `ExitStatus`, `Signaled` y `Signal` (con `os/exec`, toma `ProcessState.Sys()`). En Zig, `std.posix.W.IFEXITED`, `EXITSTATUS`, `IFSIGNALED` y `TERMSIG`.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'END'
### setup
cat > killself <<'EOF'
#!/bin/sh
kill -"$1" $$
EOF
chmod +x killself
### script
false
echo $?
./killself TERM
echo $?
END
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

La sección `### setup` la ejecuta el `sh` del sistema, así que puede usar comillas aunque tu shell todavía no las entienda.

### Si algo falla

- Sale 0 donde esperabas 1: imprimes el estado crudo de `wait` o no actualizas `last_status`.
- Sale 15 o 9 en vez de 143 o 137: falta sumar 128 cuando el hijo murió por una señal.
- Sale 0 después de `./code 3` seguido de un comentario: las líneas sin comandos están reiniciando el estado.
- El código de salida del shell siempre es 0: terminas con un valor fijo en lugar de `last_status`.

### Criterios de aceptación

- `$?` vale 0 tras `true` y 1 tras `false`.
- `$?` refleja el código de salida exacto del hijo (7, 255, 0).
- `$?` se expande dentro de una palabra.
- Un `echo` exitoso deja `$?` en 0.
- Un comando inexistente deja `$?` en 127.
- Un hijo matado por una señal da 128 más el número de la señal.
- El shell termina con el estado del último comando.
- Las líneas vacías y los comentarios no cambian el estado final.
- Un fallo previo no importa si el último comando tiene éxito.
- El shell termina con 127 si el último comando no existe.
