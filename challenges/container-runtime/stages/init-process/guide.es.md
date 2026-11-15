Ya tienes un comando que corre como PID 1 en sus propios namespaces. Ahora vas a descubrir por qué ese puesto es especial y a añadir `--init`, un init mínimo como el `docker run --init` de Docker: reenvía señales, recolecta zombis y devuelve el código del comando.

## Modelo mental

En un [PID namespace](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html "Un árbol de PID propio; el PID 1 tiene reglas especiales"), el PID 1 cumple el papel del init del sistema y el kernel lo trata distinto:

- **Señales sin manejador.** El PID 1 solo recibe las señales para las que instaló un manejador. Si `sh` es el PID 1 y se manda `SIGTERM` a sí mismo, el kernel la descarta. Desde un namespace ancestro pasa lo mismo, salvo `SIGKILL` y `SIGSTOP`, que siempre se entregan. Por eso `docker stop` espera 10 segundos y termina con `SIGKILL` cuando el PID 1 no maneja `SIGTERM`.
- **Huérfanos.** Cuando un proceso muere, sus hijos pasan a ser hijos del PID 1. Al terminar, cada proceso queda como **zombi** hasta que su padre lo recoge con [waitpid(2)](https://man7.org/linux/man-pages/man2/waitpid.2.html "Espera a que un hijo cambie de estado y libera su entrada en la tabla de procesos"). Un PID 1 que nunca espera (por ejemplo `sleep`) acumula zombis.
- **Fin del namespace.** Cuando el PID 1 termina, el kernel manda `SIGKILL` a todos los demás procesos del namespace.

`mycontainer` está fuera del contenedor: recibe las señales que le manda quien lo lanzó (por ejemplo, `kill` o Ctrl+C). Para que lleguen al contenedor tiene que reenviarlas a su PID 1, y el PID 1 decide qué hacer con ellas.

```mermaid
---
title: Reenvío de señales con --init
---
flowchart LR
  user[kill -TERM mycontainer] --> runtime[mycontainer en el host]
  runtime -->|reenvía| init[init de mycontainer: PID 1]
  init -->|reenvía| cmd[comando: hijo del PID 1]
  orphan[huérfanos] -.->|los adopta y los recoge| init
```

## Contrato

Todo lo de la etapa anterior sigue igual. Se añade:

- **Reenvío desde fuera.** Desde antes de lanzar el contenedor, `mycontainer` reenvía al PID 1 del contenedor cada `SIGHUP`, `SIGINT`, `SIGQUIT`, `SIGTERM`, `SIGUSR1` y `SIGUSR2` que reciba. No termina por recibirlas: sigue esperando al PID 1.
- **Sin `--init`** el comando es el PID 1 y se aplican las reglas del kernel: ignora las señales que no maneja y no recoge huérfanos si no espera.
- **`--init`** (opción sin valor). El PID 1 es código tuyo: hace toda la preparación del contenedor, lanza el comando como hijo (con el mismo entorno, la misma búsqueda en `PATH` y los mismos códigos 127/126) y luego:
  - reenvía al comando las seis señales anteriores;
  - recoge a cualquier hijo que termine, incluidos los huérfanos adoptados;
  - termina en cuanto termina el comando, con su código (o 128 + señal), sin esperar a los demás procesos; el kernel los mata.
- Con `--init` el comando no es el PID 1 y su padre es el PID 1. Su número exacto de PID no forma parte del contrato.

## Ejemplos

El PID 1 sobrevive a la señal que se manda a sí mismo:

```sh
mycontainer run -- sh -c 'kill -TERM $$; echo "PID 1 survived SIGTERM"'
```

```text
PID 1 survived SIGTERM
```

Las pruebas de reenvío esperan a que el contenedor arranque usando un FIFO, y luego mandan `SIGTERM` a `mycontainer`:

```sh
mkfifo ready
mycontainer run --init -- sh -c 'echo started; exec sleep 10' > ready &
pid=$!
read line < ready
kill -TERM "$pid"
status=0
wait "$pid" || status=$?
echo "exit=$status"
```

Con `--init` imprime `exit=143`: el init reenvía la señal a `sleep`, que muere, y el init sale con 128 + 15. El mismo escenario sin `--init` y con `exec sleep 2` imprime `exit=0`: `mycontainer` reenvía la señal, pero `sleep` es el PID 1, no tiene manejador y el kernel la descarta.

Un zombi visible desde dentro: `(sleep 1 &)` deja un huérfano que muere al segundo; el PID 1 es `exec sleep 3`, que nunca espera; un observador cuenta los procesos en estado `Z` a los dos segundos:

```sh
mycontainer run -- sh -c '(sleep 1 &); (sleep 2; cat /proc/[0-9]*/stat 2>/dev/null | cut -d" " -f3 | grep -c Z) & exec sleep 3'
```

Imprime `1`. Con `--init`, el init adopta al huérfano y lo recoge: imprime `0`.

Códigos de salida con `--init`:

```sh
mycontainer run --init -- sh -c 'exit 3' || echo "exit=$?"
mycontainer run --init -- sh -c 'kill -TERM $$' || echo "exit=$?"
mycontainer run --init -- sh -c 'kill -KILL $$' || echo "exit=$?"
mycontainer run --init -- sh -c 'sleep 60 & exit 4' || echo "exit=$?"
```

```text
exit=3
exit=143
exit=137
exit=4
```

El último regresa al instante: el init no espera al `sleep 60` en segundo plano.

## Casos límite

- Con `--init`, el comando sí recibe `kill -TERM $$` (ya no es el PID 1), así que termina con 143.
- El init de `--init` no debe recoger al comando con un `waitpid` específico y a los huérfanos con otro: un solo bucle con `waitpid(-1, ...)` recibe a todos; cuando el PID que regresa es el del comando, sales.
- Si llega una señal justo mientras el init crea al comando, no debe perderse. Instala los manejadores antes de crear el hijo y bloquea esas señales durante la creación; desbloquéalas en el padre cuando ya conoces el PID y en el hijo antes del `execve` (la máscara de señales se hereda a través de `execve`).
- `mycontainer` también reenvía si el contenedor se lanzó sin `--init`; que el PID 1 ignore la señal es correcto.

## Cómo implementarlo

1. En `mycontainer`, registra [el reenvío](ref:signal-handling "Instalar manejadores o recibir señales") de las seis señales antes de crear el hijo y guarda su PID en una variable que el manejador pueda leer.
2. En el hijo, restablece las señales a su acción por omisión antes de preparar el contenedor.
3. Con `--init`, tras la preparación: bloquea las señales, instala los manejadores de reenvío, crea al comando (`fork` + `execve`), guarda su PID y desbloquéalas; luego entra en el bucle de [waitpid(-1, ...)](ref:reap-children "Esperar a cualquier hijo, no solo a uno") reintentando cuando la llamada se interrumpe (`EINTR`).

Por lenguaje:

- **C**: [sigaction(2)](https://man7.org/linux/man-pages/man2/sigaction.2.html "Instalar un manejador de señales") con un manejador que solo llama a `kill(pid, sig)` (es segura dentro de un manejador). Usa `sigprocmask` alrededor del `fork`.
- **Go**: [signal.Notify](https://pkg.go.dev/os/signal#Notify "Recibir señales en un canal") con un canal con búfer, registrado antes de lanzar el proceso; una goroutine reenvía con `syscall.Kill`. Para `--init`, lanza el comando con `syscall.ForkExec` o `exec.Cmd.Start` y recoge con un único bucle de [syscall.Wait4](https://pkg.go.dev/syscall#Wait4 "Esperar a cualquier hijo con pid -1")(-1, ...); no mezcles ese bucle con `cmd.Wait()`, porque uno le robaría el estado al otro. Recuerda que en Go el init corre en varios hilos: el PID del comando no será 2.
- **Rust**: declara `signal` o `sigaction`, `kill` y `waitpid` en tu bloque `extern "C"`. El manejador es una `extern "C" fn(c_int)` que lee el PID de un `static AtomicI32`. `Command::spawn` sirve para lanzar el comando, pero recoge con tu propio `waitpid(-1, ...)` en lugar de `Child::wait`. Si bloqueas las señales con `sigprocmask` alrededor de `spawn`, desbloquéalas en el hijo con `CommandExt::pre_exec`: `std` no restablece la máscara de señales del proceso nuevo, y el comando ignoraría `SIGTERM`.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --init -- sh -c 'if [ $$ -eq 1 ]; then echo "command is PID 1"; else echo "command is not PID 1"; fi; echo "parent: $PPID"'
EOF
sh harness/run.sh < escenario.sh
```

Debe imprimir `command is not PID 1` y `parent: 1`.

## Depuración

- `exit=143` sin `--init`: `mycontainer` no maneja `SIGTERM` y muere con la acción por omisión; además deja huérfano al contenedor.
- `exit=0` tras 10 segundos con `--init`: el init no reenvía, lo hace a un PID equivocado, o la señal llegó antes de que instalaras el manejador.
- `0` zombis sin `--init`: siempre estás usando un init, o tu PID 1 no es el comando.
- `1` zombi con `--init`: tu init espera solo al PID del comando.
- `init-exits-with-command` agota el tiempo: el init espera a que terminen todos sus hijos en lugar de salir con el comando.
- `exit=1` en lugar de `exit=137`: el init no traduce la muerte por señal a 128 + N.

## Criterios de aceptación

- El PID 1 sobrevive a un `SIGTERM` que no maneja.
- Sin `--init`, un `SIGTERM` reenviado no detiene a `sleep`.
- Con `--init`, `SIGTERM` llega al comando y lo detiene.
- Con `--init`, el comando es hijo del PID 1.
- Sin `--init`, un huérfano queda zombi bajo un PID 1 que nunca espera.
- `--init` recolecta a los huérfanos que adopta.
- `--init` termina con el código del comando, o 128 + señal.
- `--init` regresa en cuanto termina el comando, aunque queden procesos en segundo plano.
