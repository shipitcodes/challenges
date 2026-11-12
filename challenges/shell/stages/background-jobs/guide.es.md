## Trabajos en segundo plano

Tu shell ya agrupa cada trabajo y lo protege con señales. Falta lo que convierte una terminal en un lugar para trabajar en paralelo: `make > build.log &` arranca un trabajo y te devuelve el control de inmediato. En esta etapa agregas `&`, la variable `$!`, los comandos internos `jobs` y `wait`, y la limpieza de hijos terminados para que no queden **zombis**.

### Modelo mental: la tabla de trabajos

Un proceso que termina no desaparece del todo: queda como _zombi_ hasta que su padre recoge su estado con `wait`. Si el shell lanza trabajos y nunca los espera, los zombis se acumulan. Con un trabajo en segundo plano el shell no puede bloquearse esperando, así que hace dos cosas:

- guarda cada trabajo en una **tabla** (número, procesos, texto del comando, estado);
- antes de cada línea, los [recoge sin bloquearse](ref:reap-nonblocking "Pregunta por un hijo terminado y regresa de inmediato si todavía corre"): `waitpid(pid, &estado, WNOHANG)` devuelve 0 si el proceso sigue vivo.

```mermaid
---
title: Vida de un trabajo en segundo plano
---
stateDiagram-v2
  [*] --> Running: línea terminada en &
  Running --> Done: el shell lo recoge antes de una línea o en jobs
  Done --> [*]: jobs lo informa una vez
  Running --> [*]: wait lo espera
  Done --> [*]: wait devuelve su estado
```

### El contrato de esta etapa

- Una línea que termina con `&` (sin comillas) lanza su comando o tubería como trabajo en **segundo plano**, en su propio grupo de procesos, y el shell no lo espera: pasa de inmediato a la siguiente línea con `$?` en 0. Un `&` en otra posición no se prueba.
- `$!` se expande al PID del último proceso del trabajo en segundo plano más reciente (vacío si nunca hubo uno).
- Cada trabajo recibe un número: 1 más el número mayor que haya en la tabla, o 1 si está vacía. Su texto es la línea sin el `&` final y sin blancos alrededor.
- Antes de ejecutar cada línea, el shell recoge sin bloquearse a todos los procesos en segundo plano que hayan terminado. Un trabajo cuyos procesos terminaron pasa a `Done`. Así, ningún hijo terminado sigue como zombi cuando empieza la siguiente línea.
- `jobs` primero recoge igual que arriba y luego imprime cada trabajo de la tabla por número, una línea por trabajo:

```text
[1] Running sleep 5
[2] Done ./code 3
```

Los trabajos `Done` se eliminan de la tabla después de mostrarse; los `Running` se quedan.

- `wait` sin argumentos espera a todos los trabajos en segundo plano, vacía la tabla y deja `$?` en 0.
- `wait PID` espera al trabajo que contiene ese proceso y deja en `$?` el estado del trabajo (el de su último proceso, con 128 + N si murió por una señal); luego lo elimina. Si ningún trabajo tiene ese PID: mensaje en stderr y estado 127.
- El `SIGINT` que el shell reenvía va solo al trabajo en **primer** plano: los de segundo plano siguen corriendo.
- Al terminar el script, el shell no espera a los trabajos pendientes. Las pruebas siempre esperan o terminan sus trabajos.
- En modo interactivo puedes escribir `[N] PID` en stderr al lanzar un trabajo; no se evalúa.

Ejemplo:

```sh
### setup
printf '#!/bin/sh\nexit "$1"\n' > code
chmod +x code
mkfifo channel
### script
cat channel &
echo through-fifo > channel
wait
./code 7 &
wait $!
echo $?
sleep 5 &
jobs
sh -c "kill $!"
wait $!
echo $?
```

```text
through-fifo
7
[1] Running sleep 5
143
```

La primera parte demuestra que `&` no espera: `cat channel` se bloquea hasta que alguien escriba en el FIFO, y lo hace la línea siguiente. Si tu shell esperara a `cat`, se quedaría bloqueado para siempre.

### Cómo implementarlo

1. Reconoce `&` como operador; si es el último token, marca la tubería como de segundo plano.
2. Lanza la tubería como siempre, pero en lugar de esperar, agrega un registro a la tabla con los PID, el texto y un estado por proceso. Actualiza `$!`.
3. Al inicio de cada línea y en `jobs`, recorre los procesos vivos de la tabla con `waitpid(pid, WNOHANG)` (`Child::try_wait` en Rust, `syscall.Wait4(pid, &ws, syscall.WNOHANG, nil)` en Go, `std.posix.waitpid(pid, std.posix.W.NOHANG)` en Zig). Guarda el estado del último proceso de cada trabajo.
4. Recoge desde el bucle principal, siempre por PID. Un recolector en un manejador de `SIGCHLD` con `waitpid(-1, ...)`, un hilo o una gorutina puede robarle el estado al trabajo en primer plano o cambiar la tabla en un momento que las pruebas no esperan.
5. `wait PID` usa un `waitpid` bloqueante sobre los procesos de ese trabajo que siguen vivos.

Dos pruebas usan auxiliares que leen `/proc/PID/stat` para saber si un proceso es zombi; necesitan Linux, igual que el entorno donde corre `shipcode test`.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
sleep 5 &
first=$!
sleep 6 &
jobs
sh -c "kill $first $!"
wait
jobs
printf 'b\na\n' | sort > sorted.txt &
wait
cat sorted.txt
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `background-runs-concurrently` vence por tiempo: el shell espera al trabajo aunque la línea termine en `&`.
- `jobs-reports-done-once` muestra `Running`: no recoges a los procesos terminados antes de cada línea o dentro de `jobs`.
- `jobs-reports-done-once` muestra `Done` dos veces: no eliminas los trabajos ya informados.
- `finished-jobs-are-reaped` imprime `zombie`: solo recoges en `jobs` o en `wait`.
- `wait-pid-returns-status` imprime 0: `wait PID` no devuelve el estado del trabajo.
- `dollar-bang-is-last-background-pid` no imprime `match`: `$!` no es el PID del proceso lanzado (el auxiliar `self-pid` guarda su propio PID en `pid.txt` para compararlo).
- `background-job-ignores-forwarded-sigint` muestra el trabajo terminado: reenvías `SIGINT` a todos los trabajos o pusiste el de segundo plano en el grupo del primer plano.

### Criterios de aceptación

- `&` no espera: la siguiente línea corre mientras tanto.
- Lanzar un trabajo en segundo plano deja `$?` en 0.
- `wait $!` devuelve el estado del trabajo.
- `wait` sin argumentos espera a todos los trabajos.
- `jobs` lista los trabajos en ejecución con su número.
- `wait` informa 143 si el trabajo murió por `SIGTERM`.
- `jobs` informa `Done` una sola vez y luego olvida el trabajo.
- Un trabajo terminado se recoge antes del siguiente comando (sin zombis).
- La numeración vuelve a 1 cuando no quedan trabajos.
- El `SIGINT` reenviado no alcanza a los trabajos en segundo plano.
- `$!` es el PID del último proceso en segundo plano.
- Una tubería completa puede ir en segundo plano.
