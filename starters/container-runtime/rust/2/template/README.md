# {{project_name}}

Starter de Shipcode para **container-runtime** con {{track_slug}}. Las instrucciones en inglés están más abajo.

## Qué construyes

`mycontainer`, un runtime de contenedores para Linux con una interfaz estilo `docker run`:

```text
mycontainer run [OPCIONES] [--] COMANDO [ARG...]
```

Cada `mycontainer run` lanza un proceso real en namespaces nuevos (user, PID, mount, UTS, IPC, cgroup y red), le arma una raíz propia, le aplica límites con cgroups v2 y le quita privilegios. Las guías de cada etapa definen las opciones y lo que se observa dentro y fuera del contenedor. Los errores del runtime van a stderr con el prefijo `error:` y terminan con 125; stdout queda solo para la salida del comando.

- Punto de entrada: `src/main.rs` (puedes dividirlo en módulos con `mod nombre;` y archivos en `src/`).
- Build: `mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs` (deja el binario en `.shipcode/app`).
- Run: `sh harness/run.sh` (lo usan las pruebas; ver más abajo).

## Requisitos

- Linux. Los namespaces y los cgroups no existen en macOS ni en Windows.
- Rust estable (`rustc`, probado con 1.88; no se usa Cargo), `sh` y `unshare` (util-linux).
- Permiso para crear contenedores: **root** o **user namespaces sin privilegios**, `/proc` sin rutas enmascaradas, y un **cgroup v2 delegado** con los controladores `memory`, `pids` y `cpu`.

Si el entorno no cumple algo, el arnés lo dice antes de ejecutar el escenario con líneas `error: harness: ...` y la prueba falla. Elige una de estas opciones:

**1. Docker (cualquier sistema, recomendado).** El contenedor de Docker hace de «host» para tus contenedores:

```sh
docker run --rm -it --privileged -v "$PWD":/work -w /work rust:1.88 sh
# dentro:
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sh harness/run.sh < escenario.sh
```

`--privileged` da `CAP_SYS_ADMIN`, quita los filtros de seccomp y AppArmor y deja `/sys/fs/cgroup` con escritura. Si no quieres `--privileged`, basta con `--cap-add SYS_ADMIN --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined --security-opt writable-cgroups=true`. El arnés mueve los procesos del contenedor de Docker a un cgroup hoja llamado `shipcode-harness` para poder delegar controladores; es normal en un contenedor desechable.

**2. Linux nativo como root (por ejemplo, una VM).** Ejecuta el arnés dentro de un scope delegado para no tocar los cgroups de tu sesión:

```sh
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sudo systemd-run --scope -p Delegate=yes --quiet sh harness/run.sh < escenario.sh
```

**3. Linux nativo sin root.** Necesitas user namespaces sin privilegios y un scope de usuario delegado:

```sh
# Ubuntu 23.10 o posterior las bloquea con AppArmor (verás "write failed /proc/self/uid_map").
# Esto las permite hasta el siguiente reinicio:
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
systemd-run --user --scope -p Delegate=yes --quiet sh harness/run.sh < escenario.sh
```

Si el arnés dice que falta el controlador `cpu`, delega los controladores al administrador de usuario de systemd, como documentan Docker y Podman sin root: crea `/etc/systemd/system/user@.service.d/delegate.conf` con `[Service]` y `Delegate=cpu cpuset io memory pids`, ejecuta `sudo systemctl daemon-reload` y vuelve a iniciar sesión.

## Probar un escenario localmente

Cada prueba envía por stdin un escenario: un script POSIX `sh` que llama a `mycontainer`. Copia el escenario de la guía en un archivo y ejecútalo con el arnés:

```sh
cat > escenario.sh <<'EOF'
mycontainer run -- /bin/sh -c 'echo "pid=$$"'
EOF
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sh harness/run.sh < escenario.sh
echo "exit=$?"
```

Con la etapa clone-namespaces terminada, eso imprime `pid=1` y `exit=0`.

Después usa `shipcode test` para ejecutar las pruebas de la etapa actual (y las de las etapas anteriores) en el sandbox de Shipcode, y `shipcode submit` para registrar el resultado.

## El arnés (`harness/run.sh`)

No lo modifiques: las pruebas dependen de él y es igual en todos los lenguajes. Por cada prueba:

1. Crea un directorio temporal vacío y pone tu programa en el `PATH` como `mycontainer`.
2. Comprueba que el entorno puede crear contenedores (con `unshare`) y que hay un cgroup v2 delegable.
3. Crea un cgroup vacío para la ejecución, con `memory`, `pids` y `cpu` habilitados, y exporta su ruta absoluta en `MYCONTAINER_CGROUP_PARENT`. Desde la etapa memory-cgroup, tu runtime crea ahí un cgroup por contenedor.
4. Ejecuta el escenario con `sh -e`, `LC_ALL=C`, `TZ=UTC`, `HOME` temporal y stdin `/dev/null`.
5. Al terminar mata lo que quede en esos cgroups, los elimina y borra el directorio temporal.

Si ya tienes un cgroup delegado con `memory`, `pids` y `cpu` habilitados en su `cgroup.subtree_control`, exporta `MYCONTAINER_CGROUP_PARENT` con su ruta antes de llamar al arnés y lo usará en lugar de su propio cgroup.

## Bibliotecas permitidas

Solo `std`, sin crates (no hay Cargo). Lo que `std` no expone (`clone`/`fork`, `unshare`, `mount`, `umount2`, `sethostname`, `prctl`, `ioctl`, `syscall`) lo declaras tú en un bloque `extern "C"` con los tipos de `std::os::raw`; glibc ya está enlazada. Las constantes (`CLONE_NEW*`, `MS_*`, números de syscall) se copian de los encabezados del kernel o de las páginas de manual.

Un programa de Rust es de un solo hilo mientras no crees hilos, así que puedes crear el hijo con `syscall(SYS_clone, flags | SIGCHLD, 0, 0, 0, 0)` (se comporta como `fork` con namespaces) o con `fork` + `unshare`. Los números de syscall cambian entre x86_64 y aarch64: usa `#[cfg(target_arch = ...)]`. Para ejecutar el comando sirve `std::os::unix::process::CommandExt::exec`.

## Falla inicial esperada

El starter compila y entiende el subcomando, pero `mycontainer run` todavía no hace nada: termina con código 1 y `error: implementa ...` en stderr, así que todas las pruebas fallan a propósito hasta que implementes la primera etapa.

---

# {{project_name}} (English)

Shipcode starter for **container-runtime** in {{track_slug}}.

## What you build

`mycontainer`, a Linux container runtime with a `docker run`-style interface:

```text
mycontainer run [OPTIONS] [--] COMMAND [ARG...]
```

Each `mycontainer run` starts a real process in new namespaces (user, PID, mount, UTS, IPC, cgroup and network), gives it its own root, limits it with cgroups v2 and drops its privileges. Each stage guide defines the options and what is observed inside and outside the container. Runtime errors go to stderr with the `error:` prefix and exit with 125; stdout is reserved for the command's output.

- Entry point: `src/main.rs` (you can split it into modules with `mod name;` and files in `src/`).
- Build: `mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs` (puts the binary in `.shipcode/app`).
- Run: `sh harness/run.sh` (used by the tests; see below).

## Requirements

- Linux. Namespaces and cgroups don't exist on macOS or Windows.
- stable Rust (`rustc`, tested with 1.88; Cargo isn't used), `sh` and `unshare` (util-linux).
- Permission to create containers: **root** or **unprivileged user namespaces**, a `/proc` without masked paths, and a **delegated cgroup v2** subtree with the `memory`, `pids` and `cpu` controllers.

If the environment is missing something, the harness says so before running the scenario with `error: harness: ...` lines and the test fails. Pick one of these options:

**1. Docker (any OS, recommended).** The Docker container acts as the "host" for your containers:

```sh
docker run --rm -it --privileged -v "$PWD":/work -w /work rust:1.88 sh
# inside:
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sh harness/run.sh < scenario.sh
```

`--privileged` grants `CAP_SYS_ADMIN`, removes the seccomp and AppArmor filters and makes `/sys/fs/cgroup` writable. Without `--privileged`, `--cap-add SYS_ADMIN --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined --security-opt writable-cgroups=true` is enough. The harness moves the Docker container's processes into a leaf cgroup named `shipcode-harness` so it can delegate controllers; that's expected in a throwaway container.

**2. Native Linux as root (for example, a VM).** Run the harness inside a delegated scope so your session's cgroups stay untouched:

```sh
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sudo systemd-run --scope -p Delegate=yes --quiet sh harness/run.sh < scenario.sh
```

**3. Native Linux without root.** You need unprivileged user namespaces and a delegated user scope:

```sh
# Ubuntu 23.10 and later block them with AppArmor (you'll see "write failed /proc/self/uid_map").
# This allows them until the next reboot:
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
systemd-run --user --scope -p Delegate=yes --quiet sh harness/run.sh < scenario.sh
```

If the harness reports that the `cpu` controller is missing, delegate the controllers to systemd's user manager, as rootless Docker and Podman document: create `/etc/systemd/system/user@.service.d/delegate.conf` with `[Service]` and `Delegate=cpu cpuset io memory pids`, run `sudo systemctl daemon-reload` and log in again.

## Running one scenario locally

Each test sends a scenario on stdin: a POSIX `sh` script that calls `mycontainer`. Copy the scenario from the guide into a file and run it through the harness:

```sh
cat > scenario.sh <<'EOF'
mycontainer run -- /bin/sh -c 'echo "pid=$$"'
EOF
mkdir -p .shipcode && rustc --edition 2021 -O -o .shipcode/app src/main.rs
sh harness/run.sh < scenario.sh
echo "exit=$?"
```

Once the clone-namespaces stage is done, that prints `pid=1` and `exit=0`.

Then use `shipcode test` to run the current stage's tests (and those of earlier stages) in the Shipcode sandbox, and `shipcode submit` to record the result.

## The harness (`harness/run.sh`)

Don't modify it: the tests depend on it and it's identical in every language. For each test it:

1. Creates an empty temporary directory and puts your program on `PATH` as `mycontainer`.
2. Checks that the environment can create containers (with `unshare`) and that a delegable cgroup v2 exists.
3. Creates an empty cgroup for the run, with `memory`, `pids` and `cpu` enabled, and exports its absolute path in `MYCONTAINER_CGROUP_PARENT`. From the memory-cgroup stage on, your runtime creates one cgroup per container there.
4. Runs the scenario with `sh -e`, `LC_ALL=C`, `TZ=UTC`, a temporary `HOME` and stdin `/dev/null`.
5. Afterwards it kills whatever is left in those cgroups, removes them and deletes the temporary directory.

If you already have a delegated cgroup with `memory`, `pids` and `cpu` enabled in its `cgroup.subtree_control`, export `MYCONTAINER_CGROUP_PARENT` with its path before calling the harness and it will use it instead of its own cgroup.

## Allowed libraries

`std` only, no crates (there's no Cargo). What `std` doesn't expose (`clone`/`fork`, `unshare`, `mount`, `umount2`, `sethostname`, `prctl`, `ioctl`, `syscall`) you declare yourself in an `extern "C"` block with the types from `std::os::raw`; glibc is already linked. Constants (`CLONE_NEW*`, `MS_*`, syscall numbers) come from the kernel headers or the man pages.

A Rust program is single-threaded until you create threads, so you can create the child with `syscall(SYS_clone, flags | SIGCHLD, 0, 0, 0, 0)` (it behaves like `fork` with namespaces) or with `fork` + `unshare`. Syscall numbers differ between x86_64 and aarch64: use `#[cfg(target_arch = ...)]`. To run the command, `std::os::unix::process::CommandExt::exec` works.

## Expected initial failure

The starter builds and understands the subcommand, but `mycontainer run` doesn't do anything yet: it exits with code 1 and `error: implementa ...` on stderr, so every test fails on purpose until you implement the first stage.
