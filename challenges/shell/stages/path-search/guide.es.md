## Búsqueda en PATH

Hasta ahora dejaste que tu lenguaje encontrara los programas. Ahora tu shell tiene variables propias, así que la búsqueda debe usar **su** `PATH`, el que el script acaba de cambiar con una asignación. En esta etapa escribes esa búsqueda y aprendes a distinguir dos fallos que parecen iguales: "no existe" (127) y "existe, pero no se puede ejecutar" (126).

### Modelo mental: un recorrido ordenado

`PATH` es una lista de carpetas separadas por `:`. Para un nombre sin `/`, el shell prueba cada carpeta en orden y se queda con el **primer** candidato que sea un archivo regular con permiso de ejecución. Los comandos internos se revisan antes de mirar el `PATH`: un archivo `echo` en una carpeta del `PATH` nunca reemplaza al `echo` interno.

```mermaid
---
title: Cómo se resuelve un nombre
---
flowchart TD
  start([palabra 1]) --> builtin{¿comando interno?}
  builtin -- sí --> run_builtin[ejecútalo en el shell]
  builtin -- no --> slash{¿contiene /?}
  slash -- sí --> exec_direct[exec de esa ruta]
  slash -- no --> loop[siguiente carpeta del PATH]
  loop --> candidate{¿carpeta/nombre es archivo regular ejecutable?}
  candidate -- sí --> exec_found[exec de carpeta/nombre]
  candidate -- no --> more{¿quedan carpetas?}
  more -- sí --> loop
  more -- no --> notfound[command not found, 127]
```

### El contrato de esta etapa

- Para un nombre **sin** `/` que no sea comando interno:
  - toma el valor actual de la variable `PATH` del shell y sepáralo por `:`; una entrada vacía (por ejemplo al final de `PATH=$PATH:`) significa el directorio actual;
  - para cada entrada, en orden, el candidato es `entrada/nombre`; acéptalo si es un [archivo regular](ref:file-type "Consulta el tipo y los permisos de un archivo") con [permiso de ejecución](ref:check-executable "Comprueba si el proceso puede ejecutar el archivo"); las carpetas y los archivos sin permiso se saltan;
  - ejecuta el primer candidato aceptado; `argv[0]` sigue siendo el nombre tal como se escribió;
  - si ninguno sirve (o `PATH` no existe), escribe `NOMBRE: command not found` en stderr y deja el estado en 127.
- Para un nombre **con** `/` no hay búsqueda: se ejecuta esa ruta.
  - Si no existe: `NOMBRE: No such file or directory` y estado 127.
  - Si existe pero no se puede ejecutar (falta el permiso o es una carpeta): `NOMBRE: Permission denied` y estado 126.
- Un cambio de `PATH` vale desde el comando siguiente. Como `PATH` viene del entorno, sigue exportada: los hijos también reciben el valor nuevo.
- Desde esta etapa no uses las funciones que buscan por ti (`execvp`, `execlp`, `posix_spawnp`, `execvpeZ`, `exec.LookPath`, `exec.Command` con un nombre sin `/`, `Command::new` con un nombre sin `/`). Resuelve la ruta y ejecútala con `execve`/`execv` o pasándole la ruta completa a tu API.

Ejemplo: `bin1/tool` existe sin permiso de ejecución y `bin2/tool` sí lo tiene.

```sh
### setup
mkdir bin1 bin2
printf '#!/bin/sh\necho tool from bin1\n' > bin1/tool
printf '#!/bin/sh\necho tool from bin2\n' > bin2/tool
chmod +x bin2/tool
printf 'echo should not run\n' > notes.sh
### script
PATH=$PWD/bin1:$PWD/bin2:$PATH
tool
./notes.sh
echo $?
shipcode-no-such-command
echo $?
```

```text
tool from bin2
126
127
```

Y en stderr: `./notes.sh: Permission denied` y `shipcode-no-such-command: command not found`.

### Cómo implementarlo

1. Escribe una función `lookup(nombre)` que reciba el `PATH` de tus variables y devuelva la ruta encontrada o "no encontrado".
2. Para cada candidato, consulta el tipo de archivo (regular) y el permiso de ejecución (`access(ruta, X_OK)` en C y Zig, `syscall.Access` en Go, el modo de `fs::metadata` en Rust).
3. Si `lookup` falla, informa 127 sin crear un hijo (o en el hijo, antes de `exec`, terminando con `_exit(127)`).
4. Para rutas con `/`, interpreta el error de `exec`: `ENOENT` es 127; `EACCES` (también al intentar ejecutar una carpeta) es 126. Escribe los mensajes con el texto exacto del contrato, no con el mensaje de error de tu lenguaje: Go escribe `no such file or directory` en minúsculas y Rust agrega `(os error 2)`.

Nota para Go: `os/exec` rechaza programas encontrados en entradas relativas del `PATH` (`ErrDot`). Si construyes tú la ruta (`./here`) y usas `syscall.ForkExec` o un `exec.Cmd` con `Path` ya resuelto, no hay problema.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'END'
### setup
mkdir bin1
cat > bin1/hello <<'EOF'
#!/bin/sh
echo hello from bin1
EOF
chmod +x bin1/hello
### script
PATH=$PWD/bin1:$PATH
hello
./hello
echo $?
./bin1
echo $?
END
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- Sigue encontrando `tool from bin1`: no compruebas el permiso de ejecución o usas la búsqueda de tu lenguaje.
- `skips-directories` falla con 126: aceptas una carpeta como candidato.
- `missing-everywhere-is-127` imprime el archivo: tu búsqueda usa el `PATH` original del proceso, no el de tus variables.
- `children-inherit-path` falla: el `PATH` nuevo no llega al entorno del hijo.
- Sale `fake echo`: buscas en el `PATH` antes de revisar los comandos internos.

### Criterios de aceptación

- Encuentra un programa en una carpeta del `PATH`.
- Gana la primera coincidencia y un `PATH` nuevo aplica de inmediato.
- Salta archivos sin permiso de ejecución.
- Salta carpetas con el nombre del comando.
- Si ninguna carpeta del `PATH` lo tiene: mensaje y 127.
- Una entrada vacía del `PATH` es el directorio actual.
- Un nombre con `/` no se busca en el `PATH`.
- Un archivo sin permiso de ejecución da 126.
- Ejecutar una carpeta da 126.
- Los comandos internos tienen prioridad sobre el `PATH`.
- Los hijos reciben el `PATH` modificado.
