El contenedor ya ve solo lo suyo, pero todavía puede consumir toda la memoria y crear procesos sin fin. Los namespaces deciden qué _ve_ un proceso; los **cgroups** deciden cuánto puede _usar_. En esta etapa cada contenedor recibe su propio cgroup v2 con límite de memoria y de procesos.

## Modelo mental

[cgroups v2](https://docs.kernel.org/admin-guide/cgroup-v2.html "Documentación del kernel: jerarquía única, controladores y archivos de interfaz") es un árbol de directorios montado en `/sys/fs/cgroup`. Cada directorio es un grupo de procesos; sus archivos son la interfaz:

- `mkdir` crea un cgroup y `rmdir` lo elimina (solo si ya no tiene procesos).
- Escribir un PID en `cgroup.procs` mueve ese proceso (con todos sus hilos) al grupo. Sus hijos nacen ahí.
- Un controlador (`memory`, `pids`, `cpu`) solo está disponible en un cgroup si su padre lo habilitó en `cgroup.subtree_control`. El arnés ya preparó un padre así y te da su ruta en `MYCONTAINER_CGROUP_PARENT`.
- `memory.max`: tope de memoria en bytes. Al superarlo, el kernel intenta liberar memoria y, si no puede, el **OOM killer** mata con `SIGKILL` al proceso que más usa. De ahí el famoso código 137 (128 + 9).
- `pids.max`: tope de tareas (procesos _e hilos_). Al llegar, `fork` y `clone` fallan con `EAGAIN`; nadie muere.

```mermaid
---
title: Cgroups de una ejecución de pruebas
---
flowchart TD
  parent["MYCONTAINER_CGROUP_PARENT (creado por el arnés)"] --> c1["mycontainer-4121: memory.max = 33554432"]
  parent --> c2["mycontainer-4130: pids.max = 16"]
  c1 --> p1[PID 1 del contenedor y sus hijos]
  c2 --> p2[PID 1 del otro contenedor]
```

Con un [cgroup namespace](https://man7.org/linux/man-pages/man7/cgroup_namespaces.7.html "Hace que un cgroup se vea como la raíz del árbol para los procesos del namespace") el contenedor ve su propio cgroup como raíz: `/proc/self/cgroup` dice `0::/` y, al montar cgroup2 dentro, ve sus propios límites en `/sys/fs/cgroup`. La raíz del namespace es el cgroup en el que está el proceso **cuando crea** el namespace, así que primero se mueve al contenedor y después se crea el namespace.

## Contrato

Todo lo anterior se mantiene. Desde esta etapa:

- `mycontainer` lee `MYCONTAINER_CGROUP_PARENT`: la ruta absoluta de un cgroup v2 con `memory`, `pids` y `cpu` habilitados en su `cgroup.subtree_control`. Si no está definida o está vacía, termina con 125 y `error:`.
- **Cada** contenedor, con o sin límites, recibe un cgroup nuevo dentro de ese padre, con un nombre que no choque con el de otro contenedor en ejecución (por ejemplo, `mycontainer-<PID de mycontainer>`).
- Antes de que empiece el comando, `mycontainer` escribe los límites pedidos y mueve al PID 1 del contenedor (su PID visto desde el host) escribiéndolo en `cgroup.procs`.
- `--memory TAMAÑO` escribe `memory.max` en bytes y, si el archivo `memory.swap.max` existe, escribe `0` en él para que el límite no se esquive usando swap.
- `--pids N` escribe `pids.max`.
- Sin opciones, los límites quedan en su valor inicial: `max`.
- Dentro, el contenedor tiene un cgroup namespace nuevo con raíz en su cgroup (`/proc/self/cgroup` es `0::/`) y cgroup2 montado **de solo lectura** en `/sys/fs/cgroup`.
- Cuando el contenedor termina, por la razón que sea, `mycontainer` elimina su cgroup antes de salir.

**Valores.**

- `TAMAÑO` son dígitos con un sufijo opcional `k`, `m` o `g`, en mayúscula o minúscula, que multiplica por 1024, 1024² o 1024³. El resultado debe ser al menos `6m` (6 291 456 bytes, el mínimo de Docker) y caber en un entero con signo de 64 bits. No hay decimales ni signo.
- `N` es un entero de 1 a 4 194 304.
- Un valor inválido termina con 125 y `error:` sin crear el contenedor.
- El kernel redondea `memory.max` hacia abajo a un múltiplo del tamaño de página; las pruebas usan múltiplos de 4096.

## Ejemplos

```sh
mycontainer run --memory 64m --pids 32 -- cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max
mycontainer run -- cat /proc/self/cgroup
```

```text
67108864
32
0::/
```

`dd` con un bloque de 64 MiB reserva ese búfer y lo llena. Con 32 MiB de límite, el OOM killer lo mata; `sh` sobrevive y ve el 137:

```sh
mycontainer run --memory 32m -- sh -c 'dd if=/dev/zero of=/dev/null bs=67108864 count=1 2>/dev/null; echo "dd exit=$?"'
mycontainer run --memory 32m -- dd if=/dev/zero of=/dev/null bs=67108864 count=1 2>/dev/null || echo "exit=$?"
```

```text
dd exit=137
exit=137
```

En el segundo caso `dd` es el PID 1, así que `mycontainer` termina con 137. Las pruebas también miran desde fuera mientras el contenedor corre:

```sh
mkfifo ready
mycontainer run --memory 48m --pids 20 -- sh -c 'echo up; exec sleep 2' > ready &
pid=$!
read line < ready
for d in "$MYCONTAINER_CGROUP_PARENT"/*/; do
  cat "$d/memory.max" "$d/pids.max"
  echo "processes: $(( $(wc -l < "$d/cgroup.procs") ))"
done
wait "$pid"
echo "cgroups left: $(( $(find "$MYCONTAINER_CGROUP_PARENT" -type d | wc -l) - 1 ))"
```

```text
50331648
20
processes: 1
cgroups left: 0
```

Con `--pids 16`, un `sh` que intenta lanzar 30 procesos en segundo plano falla al crear el 16.º (`sh` cuenta como uno), y el escenario imprime `fork refused`; con `--pids 64` los lanza todos.

## Casos límite

- **Hilos.** `pids.max` cuenta hilos. Mover un proceso a un cgroup nunca falla por el límite, pero crear tareas nuevas sí. En Go, el hijo que relanzas tiene varios hilos y puede necesitar otro mientras espera; las pruebas usan límites de al menos 16, pero tenlo en cuenta si haces tus propias pruebas.
- **Orden del cgroup namespace.** Si creas `CLONE_NEWCGROUP` en el mismo `clone` que los demás namespaces, su raíz será el cgroup del arnés y `/proc/self/cgroup` mostrará una ruta. Crea el namespace con `unshare(CLONE_NEWCGROUP)` en el hijo **después** de que el padre lo movió (es decir, después de leer el pipe).
- **Limpieza.** Justo después de que termina el PID 1, `rmdir` puede fallar con `EBUSY` durante un instante mientras el kernel termina de vaciar el grupo: reintenta unos milisegundos. Elimina el cgroup también cuando el comando no existe o el OOM killer mató al PID 1.
- **Solo lectura.** Dentro, `/sys/fs/cgroup` es de solo lectura: el contenedor no puede subirse sus propios límites.
- Si el padre no puede preparar el cgroup (por ejemplo, `mkdir` falla), mata al hijo, espera a que termine y sal con 125.

## Cómo implementarlo

1. Valida `--memory` y `--pids` al analizar las opciones y lee `MYCONTAINER_CGROUP_PARENT`.
2. En el padre, tras crear al hijo y escribir los mapas de IDs: crea el directorio del cgroup, [escribe](ref:write-file "Escribir un valor en un archivo de interfaz del cgroup") los límites y el PID del hijo en `cgroup.procs`, y solo entonces libera al hijo.
3. En el hijo, después de leer el pipe: [unshare(CLONE_NEWCGROUP)](ref:unshare-cgroup "Crear el cgroup namespace una vez dentro del cgroup del contenedor"); al construir la raíz, crea `/sys/fs/cgroup` y monta ahí `cgroup2` con `MS_RDONLY | MS_NOSUID | MS_NODEV | MS_NOEXEC`.
4. En el padre, después de `waitpid`: elimina el directorio, reintentando si devuelve `EBUSY`.

- **Go**: `unshare` afecta solo al hilo que lo llama. Fija el hilo principal con `runtime.LockOSThread()` en una función `init()` y haz en ese mismo hilo el `unshare`, el montaje de cgroup2 y el `syscall.Exec`.
- **C** y **Rust**: el hijo tiene un solo hilo, así que basta con llamar a `unshare` después de leer el pipe.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --memory 32m --pids 16 -- sh -c 'cat /proc/self/cgroup /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max'
echo "padre: $MYCONTAINER_CGROUP_PARENT"
EOF
sh harness/run.sh < escenario.sh
```

## Depuración

- `MYCONTAINER_CGROUP_PARENT is not set` fuera del arnés: ejecútalo a través de `sh harness/run.sh`, o exporta la ruta de un cgroup delegado.
- `/proc/self/cgroup` muestra `0::/shipcode-run-.../mycontainer-...`: creaste el cgroup namespace antes de mover al proceso.
- `mount cgroup2: Operation not permitted`: el cgroup namespace no pertenece al user namespace del contenedor; créalo desde dentro, con `unshare`.
- `dd exit=0` con `--memory 32m`: no escribiste `memory.max`, moviste al proceso a otro cgroup o el límite se escapa por swap.
- `cgroups left: 1`: no eliminas el cgroup, o lo intentas antes de que el contenedor termine.
- `write cgroup.procs: Permission denied` sin root: el padre debe estar delegado a tu usuario; el arnés se encarga si usas sus instrucciones.

## Criterios de aceptación

- El contenedor ve su `memory.max` y su `pids.max`.
- Sin opciones, ambos límites valen `max`.
- Los tamaños aceptan bytes y los sufijos `k`, `m` y `g`.
- El contenedor se ve como raíz de un árbol de cgroups de solo lectura.
- Desde fuera hay un cgroup con los límites, que se elimina al terminar.
- Superar `memory.max` mata al proceso que reserva memoria (137).
- Si el que muere es el PID 1, `mycontainer` termina con 137.
- La misma reserva funciona con un límite mayor.
- `pids.max` rechaza procesos nuevos por encima del límite.
- Dos contenedores en ejecución tienen cgroups separados.
- El cgroup se elimina aunque el comando falle o lo maten.
- Valores no válidos de `--memory` y `--pids` terminan con 125.
