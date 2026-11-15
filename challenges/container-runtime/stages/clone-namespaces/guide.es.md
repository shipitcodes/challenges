Este es el punto de partida del reto. Al terminar la etapa, `mycontainer run -- COMANDO` ejecutará `COMANDO` como PID 1 de un árbol de procesos propio, con su propio hostname, sus propios montajes y un usuario root que, visto desde el host, eres tú.

## Cómo se prueba tu programa

`mycontainer` es un CLI: no lee stdin. Cada prueba envía al arnés (`sh harness/run.sh`) un **escenario**, un script POSIX `sh` que llama a `mycontainer` como lo harías en una terminal, y compara exactamente lo que imprime el escenario y su código de salida. Por ejemplo, este escenario:

```sh
mycontainer run -- /bin/sh -c 'echo "pid=$$"'
```

debe imprimir `pid=1` y terminar con 0. El arnés:

- pone tu binario `.shipcode/app` en el `PATH` como `mycontainer`;
- comprueba que el entorno puede crear contenedores (si no, lo explica con líneas `error: harness:` y la prueba falla);
- ejecuta el escenario con `sh -e` en un directorio temporal vacío, con `LC_ALL=C` y stdin `/dev/null`.

Con `sh -e`, si `mycontainer` termina con un código distinto de 0 fuera de un `||` o un `if`, el escenario se detiene con ese código. Por eso las pruebas de errores se escriben como `mycontainer run ... || echo "exit=$?"`. En cada `shipcode test` también se vuelven a ejecutar las pruebas de las etapas anteriores.

El starter compila y distingue el subcomando, pero `run` termina con `error: implementa ...` y código 1: todas las pruebas fallan a propósito hasta que lo implementes. Necesitas un entorno que pueda crear namespaces; la sección «Requisitos» del README explica las opciones (Docker con `--privileged` es la más simple).

## Modelo mental

Un namespace envuelve un recurso global del kernel para que un grupo de procesos vea su propia copia. [clone(2)](https://man7.org/linux/man-pages/man2/clone.2.html "Crea un proceso hijo; las banderas CLONE_NEW* lo colocan en namespaces nuevos") y [unshare(2)](https://man7.org/linux/man-pages/man2/unshare.2.html "Saca al proceso que llama de los namespaces que indiques y crea unos nuevos") reciben banderas `CLONE_NEW*`. En esta etapa usas cinco:

- `CLONE_NEWUSER` ([user namespace](https://man7.org/linux/man-pages/man7/user_namespaces.7.html "Aísla UID, GID y capabilities: puedes ser root dentro sin serlo fuera")): IDs de usuario y grupo propios.
- `CLONE_NEWPID` ([PID namespace](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html "Un árbol de PID propio; el primer proceso es el PID 1")): un árbol de procesos que empieza en 1.
- `CLONE_NEWNS`: una copia propia de la tabla de montajes.
- `CLONE_NEWUTS`: hostname propio.
- `CLONE_NEWIPC`: colas de mensajes y memoria compartida System V propias.

**El user namespace va primero.** Sin root, el kernel solo deja crear los demás namespaces a quien tiene `CAP_SYS_ADMIN` en su user namespace, y crear uno nuevo te da todas las capabilities _dentro_ de él. Si pasas `CLONE_NEWUSER` junto con las demás banderas en una sola llamada, el kernel crea primero el user namespace y los demás le pertenecen. Por eso el mismo código funciona con root y sin root.

**Un user namespace nuevo no tiene IDs.** El hijo aparece como `nobody` (65534) hasta que alguien escribe `/proc/PID/uid_map` y `/proc/PID/gid_map`. Cada línea es `ID-dentro ID-fuera cantidad`. Aquí mapeas un solo ID: `0 U 1` y `0 G 1`, donde U y G son el UID y GID efectivos de `mycontainer`. Antes de `gid_map` hay que escribir `deny` en `/proc/PID/setgroups`: un proceso sin privilegios no puede escribir `gid_map` de otro modo, y haciéndolo siempre el comportamiento no depende de si eres root.

**El PID 1 es el primer proceso del namespace.** `CLONE_NEWPID` coloca al _hijo_ en el PID namespace nuevo; con `unshare(CLONE_NEWPID)` el que llama se queda fuera y solo sus hijos posteriores entran.

**`/proc` hay que montarlo de nuevo.** Un procfs muestra los procesos del PID namespace de quien lo montó. Si el contenedor conserva el `/proc` del host, `echo $$` dice 1 pero `/proc/1` es el init del host. Antes de montar nada, marca todos los montajes como privados (`MS_REC | MS_PRIVATE` sobre `/`) para que nada se propague al host.

Como los mapas se escriben desde fuera, el padre y el hijo se coordinan con un pipe:

```mermaid
---
title: Arranque de un contenedor
---
sequenceDiagram
  participant P as mycontainer (padre, en el host)
  participant C as hijo (PID 1 en namespaces nuevos)
  P->>C: clone(CLONE_NEWUSER | CLONE_NEWPID | ... | SIGCHLD)
  Note over C: bloqueado leyendo el pipe
  P->>P: escribe setgroups, uid_map y gid_map
  P->>C: escribe un byte en el pipe
  C->>C: montajes privados, proc nuevo, sethostname
  C->>C: execve(COMANDO) con el entorno limpio
  C-->>P: termina
  P->>P: waitpid y sale con el mismo código
```

## Contrato

**Línea de comandos.** `mycontainer run [OPCIONES] [--] COMANDO [ARG...]`

- Las opciones se leen hasta `--` (que se consume) o hasta el primer argumento que no empieza con `-`. Lo que sigue es el comando y sus argumentos, sin cambios, aunque empiecen con `-`.
- Una opción con valor toma el argumento siguiente tal cual, aunque empiece con `-`. No existe la forma `--opcion=valor`.
- Opción de esta etapa: `--hostname NOMBRE`, de 1 a 63 caracteres entre letras, dígitos, `-` y `.`, que empieza con letra o dígito. Por omisión, `container`. Las etapas siguientes añaden opciones; cualquier otra es un error.

**Dentro del contenedor.**

- Namespaces nuevos de user, PID, mount, UTS e IPC (las etapas memory-cgroup y network-namespace añaden cgroup y red).
- `uid_map` = `0 U 1`, `gid_map` = `0 G 1` y `setgroups` = `deny`.
- El comando es el PID 1, con todos los montajes privados y un procfs nuevo en `/proc`.
- El hostname es `NOMBRE`.
- El entorno es exactamente `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`, `HOME=/root` y `HOSTNAME=<hostname>`; nada del entorno de `mycontainer` pasa al contenedor.
- Si `COMANDO` no contiene `/`, se busca en ese `PATH`, en orden, el primer archivo regular ejecutable.
- stdin, stdout y stderr se heredan. `mycontainer` nunca escribe en stdout.
- En esta etapa el contenedor todavía ve el sistema de ficheros del host; el directorio de trabajo entra en el contrato en la etapa pivot-root.

**Código de salida de `mycontainer`.** `mycontainer` espera al PID 1. Cuando el PID 1 termina, el kernel mata al resto de procesos del contenedor.

- El código del comando; si una señal N lo mató, 128 + N.
- 127 si el comando no existe (también una ruta absoluta inexistente); 126 si existe pero no se puede ejecutar.
- 125 si el uso es incorrecto o el runtime falla: falta el subcomando, subcomando desconocido, falta el comando (`run` o `run --` solos), opción desconocida, opción sin valor o hostname inválido.
- En 125, 126 y 127 escribe en stderr un mensaje que empiece con `error:`.

## Ejemplos

```sh
before=$(uname -n)
mycontainer run --hostname box -- uname -n
mycontainer run --hostname web-01.local -- cat /proc/sys/kernel/hostname
if [ "$(uname -n)" = "$before" ]; then echo "host hostname unchanged"; fi
```

```text
box
web-01.local
host hostname unchanged
```

Los mapas de IDs se comparan con tu UID real, así que la prueba funciona como root y sin root:

```sh
mycontainer run -- id -u
mycontainer run -- cat /proc/self/uid_map > uid_map
if [ "$(tr -s ' ' < uid_map)" = " 0 $(id -u) 1" ]; then echo "uid_map: 0 -> your uid"; fi
```

```text
0
uid_map: 0 -> your uid
```

Argumentos, stdin y stderr pasan sin cambios, y las opciones después de `--` son del comando:

```sh
printf 'from stdin\n' | mycontainer run -- sh -c 'read line; printf "%s|%s|%s\n" "$line" "$1" "$2"' sh 'two words' '*'
mycontainer run -- sh -c 'echo "$1"' sh --hostname
mycontainer run -- sh -c 'exit 7' || echo "exit=$?"
mycontainer run -- no-such-command || echo "exit=$?"
```

```text
from stdin|two words|*
--hostname
exit=7
exit=127
```

## Cómo implementarlo

1. Analiza las opciones y valida todo **antes** de crear el hijo: los errores de uso no deben dejar procesos a medias.
2. Crea un pipe y [el hijo](ref:spawn-in-namespaces "Crear el hijo dentro de los namespaces nuevos") con las cinco banderas más `SIGCHLD` (para poder esperarlo con `waitpid`). El hijo cierra su copia del extremo de escritura y se bloquea leyendo; así, si el padre muere, el hijo recibe fin de archivo y sale.
3. El padre escribe `deny` en `/proc/PID/setgroups` y luego los dos mapas, y libera al hijo escribiendo en el pipe.
4. El hijo hace privados los montajes, monta `proc` en `/proc`, fija el hostname, prepara el entorno, busca el comando y [lo ejecuta](ref:exec-command "Reemplazar el proceso por el comando con el entorno indicado"). Si `execve` falla, imprime el error y termina con 127 (`ENOENT`) o 126 (cualquier otro).
5. El padre espera al hijo y traduce [su estado](ref:wait-status "Cómo distinguir una salida normal de una muerte por señal"): código normal o 128 + señal.

Por lenguaje:

- **C**: [clone()](https://man7.org/linux/man-pages/man2/clone.2.html "Crea el hijo; con una pila propia y las banderas CLONE_NEW*") necesita una pila para el hijo (por ejemplo, 1 MiB con `mmap`) y recibe la dirección de su _final_. `execvp` busca con el `PATH` del proceso actual, no con el del entorno que le pasas: llama a `clearenv` y `setenv` antes, o busca tú.
- **Go**: el runtime de Go tiene varios hilos y `CLONE_NEWUSER` exige un proceso de un solo hilo. El patrón es relanzar tu binario: `exec.Command("/proc/self/exe", <argumento interno>)` con `SysProcAttr.Cloneflags`, `UidMappings`, `GidMappings` y `GidMappingsEnableSetgroups: false`. Go escribe los mapas y `deny` por ti antes de que el hijo arranque. Distingue el modo hijo con un primer argumento interno y pásale la configuración por un pipe en `ExtraFiles` o por una variable de entorno. Para ejecutar el comando usa [syscall.Exec](https://pkg.go.dev/syscall#Exec "Reemplaza el proceso por el comando, con el entorno que indiques"); `exec.LookPath` usaría el `PATH` del proceso, no el del contenedor.
- **Rust**: `std` no expone `clone` ni `unshare`; decláralos en un bloque [extern "C"](https://doc.rust-lang.org/reference/items/external-blocks.html "Declarar funciones de libc que std no expone"). Tu programa tiene un solo hilo, así que `syscall(SYS_clone, flags | SIGCHLD, 0, 0, 0, 0)` se comporta como un `fork` con namespaces (SYS_clone es 56 en x86_64 y 220 en aarch64). Para ejecutar el comando, `Command::new(ruta).env_clear().env(...)` y [exec](https://doc.rust-lang.org/std/os/unix/process/trait.CommandExt.html#tymethod.exec "Reemplaza el proceso por el comando; solo regresa si falla").

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --hostname box -- sh -c 'echo "pid=$$ host=$(uname -n) uid=$(id -u)"'
EOF
sh harness/run.sh < escenario.sh   # tras compilar con el build de shipcode.yml
```

Debe imprimir `pid=1 host=box uid=0`. Las comillas simples importan: con comillas dobles, `$$` lo expandiría el shell del escenario y no el del contenedor.

## Depuración

- `write /proc/PID/uid_map: Operation not permitted`: sin root solo puedes mapear tu propio UID, en una sola línea; `gid_map` exige escribir `deny` en `setgroups` antes. Si el arnés ya avisó `error: harness:`, el problema es el entorno (por ejemplo, la restricción de AppArmor de Ubuntu).
- `clone`/`unshare` con `EINVAL` en Go: llamaste a `unshare(CLONE_NEWUSER)` desde un proceso con varios hilos; usa `SysProcAttr`.
- `pid=1`, pero `/proc/1/comm` no es `sh` o hay muchos procesos en `/proc`: no montaste un procfs nuevo.
- La prueba se cuelga: el hijo espera en el pipe y nadie cierra el extremo de escritura, o el padre espera al hijo antes de liberarlo.
- `env` muestra `MYCONTAINER_CGROUP_PARENT` u otras variables: no limpiaste el entorno.
- `exit=1` en lugar de `exit=7`: estás devolviendo «falló» en vez del código del hijo.
- Ves `pid=4027` o similar: `$$` se expandió fuera del contenedor (revisa las comillas).

## Criterios de aceptación

- El comando se ejecuta como PID 1 en su propio namespace de PID.
- `--hostname` cambia el hostname del contenedor, no el del host.
- Sin `--hostname`, el hostname es `container`.
- Root dentro se mapea a tu UID y GID; `setgroups` vale `deny`.
- Los namespaces IPC, mount, PID, user y UTS son distintos de los del host.
- `/proc` dentro muestra solo los procesos del contenedor.
- `mycontainer` termina con el código de salida del comando.
- Un comando que no existe termina con 127.
- Un archivo que no se puede ejecutar termina con 126.
- Argumentos, stdin, stdout y stderr pasan sin cambios.
- El comando recibe un entorno limpio: `PATH`, `HOME` y `HOSTNAME`.
- Los errores de uso terminan con 125 y reportan `error:` en stderr.
