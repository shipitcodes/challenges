## Señales y grupos de procesos

Tu shell ya ejecuta tuberías completas con redirecciones. Pero si alguien presiona Ctrl-C, hoy muere todo, shell incluido. Un shell de verdad funciona al revés: el trabajo que está corriendo se interrumpe y el shell sigue ahí, listo para el siguiente comando. En esta etapa organizas cada trabajo en su propio **grupo de procesos**, haces que el shell sobreviva a `SIGINT` y le reenvías esa señal al trabajo en primer plano.

### Modelo mental: trabajos y grupos

Un **trabajo** (_job_) es el conjunto de procesos de una línea: un comando o toda una tubería. Cada trabajo vive en su propio [grupo de procesos](ref:process-group "Agrupa procesos para enviarles señales juntos"), cuyo identificador (PGID) es el PID de su primer proceso. Con [kill](ref:send-signal "Envía una señal a un proceso, o a un grupo completo si el PID es negativo") y un PID negativo, `kill(-pgid, SIGINT)`, la señal llega a **todos** los procesos del grupo a la vez.

```mermaid
---
title: SIGINT reenviado al trabajo en primer plano
---
sequenceDiagram
  participant X as Quien interrumpe
  participant S as Shell
  participant J as Grupo del trabajo
  S->>J: lanza la tubería (PGID = primer PID)
  X->>S: SIGINT
  S->>J: kill(-PGID, SIGINT)
  J-->>S: los procesos mueren por SIGINT
  S->>S: $? = 130 y sigue con la siguiente línea
```

En una terminal real es la propia terminal la que envía Ctrl-C al grupo en primer plano. En las pruebas no hay terminal: la señal llega al shell (por ejemplo, un hijo ejecuta `kill -INT $PPID`) y el shell la reenvía. En ambos casos se cumple lo mismo: el trabajo se interrumpe y el shell no.

### El contrato de esta etapa

- `$$` se expande al PID del shell en decimal ([getpid](ref:shell-pid "Devuelve el PID del proceso actual")), fuera de comillas o dentro de comillas dobles; dentro de comillas simples es texto.
- Cada trabajo que lanza procesos va en un grupo nuevo: el PGID es el PID de su primer proceso y todos los procesos de la tubería entran en ese grupo **antes** de ejecutar su programa.
- El shell [atrapa](ref:catch-signal "Instala una función que se ejecuta al recibir una señal") `SIGINT` con un manejador (no lo ignora con `SIG_IGN`):
  - si hay un trabajo en primer plano, le envía `SIGINT` a su grupo completo;
  - si no lo hay, no hace nada; el shell nunca termina por `SIGINT`.
- Un `SIGINT` que llega **mientras** el trabajo se está creando también debe llegarle. Dos técnicas válidas:
  - [bloquear](ref:block-signal "Retrasa la entrega de una señal hasta desbloquearla") `SIGINT` antes de crear el primer proceso y desbloquearlo cuando el grupo esté completo y registrado (la señal pendiente se entrega en ese momento);
  - que el manejador marque una bandera "SIGINT pendiente" y que el shell, apenas registra el grupo, reenvíe la señal si la bandera está activa.
- Los hijos arrancan con `SIGINT` en su acción por defecto y desbloqueado. Un manejador se restablece solo al hacer `exec`, pero `SIG_IGN` y la máscara de señales bloqueadas **se heredan**.
- Un trabajo interrumpido deja `$?` en 130 (128 + 2) y el shell sigue con la siguiente línea. Si era el último comando del script, el shell termina con 130.
- El reenvío va solo al grupo del trabajo, nunca al grupo del propio shell: con `kill(0, ...)` mandarías la señal también a tu shell y al arnés de pruebas.
- Fuera de alcance: detener trabajos con Ctrl-Z (`SIGTSTP`), `fg` y `bg`.

Ejemplo (`sigparent` le manda `SIGINT` a su padre, tu shell, y después duerme 30 segundos):

```sh
### setup
printf '#!/bin/sh\nkill -INT $PPID\nexec sleep 30\n' > sigparent
chmod +x sigparent
### script
sh -c "kill -INT $$"
echo survived
./sigparent
echo $?
./sigparent | cat
echo $?
sh -c "test $$ = \$PPID && echo parent-matches"
```

```text
survived
130
130
parent-matches
```

Si el reenvío no funciona, `sleep 30` sigue corriendo y la prueba vence por tiempo.

### Cómo implementarlo

1. Expande `$$` igual que `$?`, con el PID de tu proceso.
2. Al lanzar cada proceso de un trabajo, colócalo en el grupo:
   - C y Zig: `setpgid(0, pgid)` en el hijo y `setpgid(hijo, pgid)` en el padre (las dos llamadas evitan una carrera); el primer hijo usa `pgid = 0`, que significa "mi propio PID".
   - Rust: `CommandExt::process_group(0)` para el primero y `process_group(pgid)` para los demás.
   - Go: `SysProcAttr{Setpgid: true, Pgid: pgid}` (con `Pgid: 0` para el primero).
3. Guarda el PGID del trabajo en primer plano en una variable que el manejador pueda leer sin riesgo (`volatile sig_atomic_t` en C, un atómico en Rust, Go y Zig) y ponla en 0 cuando el trabajo termine.
4. El manejador solo hace operaciones seguras: leer esa variable, marcar la bandera y llamar a `kill`. No escribas mensajes ni reserves memoria ahí.
5. En el hijo, antes de `exec`, restablece `SIGINT` (y `SIGPIPE`) a `SIG_DFL` y restaura la máscara original si la bloqueaste.

Por lenguaje:

- C: `sigaction` con `SA_RESTART` (para que `waitpid` y `read` se reanuden), `sigprocmask`, `kill`, `setpgid`.
- Rust: la biblioteca estándar no maneja señales; se permiten declaraciones `extern "C"` mínimas de la libc, sin crates. Por ejemplo:

```rust
use std::os::raw::c_int;
extern "C" {
    fn signal(signum: c_int, handler: usize) -> usize;
    fn kill(pid: i32, sig: c_int) -> c_int;
}
const SIGINT: c_int = 2; // Linux y macOS
```

En Rust, el manejador es una función `extern "C" fn(c_int)` que lee un `AtomicI32` con el PGID; usa la técnica de la bandera pendiente con un `AtomicBool`.

- Go: `signal.Notify(ch, syscall.SIGINT)` y una gorutina que reenvía con `syscall.Kill(-pgid, syscall.SIGINT)`; usa la bandera pendiente con `atomic.Bool`. Como Go captura la señal con un manejador, los hijos la reciben con su acción por defecto.
- Zig: `std.posix.sigaction`, `std.posix.sigprocmask`, `std.posix.kill` y `std.posix.setpgid`. El PID propio está en `std.os.linux.getpid()` (Linux) o `std.c.getpid()` (macOS).

### Uso interactivo (no se evalúa)

Si tu shell corre en una terminal, para que los programas interactivos funcionen dentro de su grupo: dale la terminal a cada trabajo en primer plano con [tcsetpgrp](https://man7.org/linux/man-pages/man3/tcsetpgrp.3.html "Elige qué grupo de procesos recibe la entrada y las señales de la terminal"), recupérala cuando termine e ignora `SIGTTOU` en el shell. Así, Ctrl-C lo entrega la terminal directamente al trabajo. En Go, `SysProcAttr{Foreground: true}` hace ese cambio por ti.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
sh -c "kill -INT $$"
echo survived
sh -c 'kill -INT $$; echo not-reached'
echo $?
sh -c 'kill -INT 0'
echo $?
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

Debes ver `survived`, `130`, `130` y `exit=0`.

### Si algo falla

- El shell termina con 130 en `shell-survives-sigint`: no atrapaste `SIGINT`.
- `forwards-sigint-to-foreground-job` vence por tiempo: no reenvías la señal, la reenvías a un PID que no es el grupo, o la señal llegó antes de que registraras el trabajo y se perdió.
- `whole-pipeline-is-interrupted` vence por tiempo: solo señalas al último proceso, o los procesos de la tubería quedaron en grupos distintos.
- `children-start-with-default-sigint` imprime `not-reached`: los hijos heredaron `SIG_IGN` o la máscara con `SIGINT` bloqueado.
- `job-has-its-own-process-group` termina con código 130 o falla todo: el hijo está en el grupo del shell, así que `kill -INT 0` también le pega al shell y al arnés.

### Criterios de aceptación

- `$$` es el PID del shell (el padre del hijo).
- `SIGINT` enviado al shell no lo termina.
- El shell reenvía `SIGINT` al trabajo en primer plano (130) y sigue.
- `SIGINT` llega a todos los procesos de la tubería.
- Los hijos arrancan con `SIGINT` en su acción por defecto.
- Cada trabajo vive en su propio grupo de procesos.
- Si el último trabajo se interrumpe, el shell sale con 130.
