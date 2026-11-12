Ya tienes procesos aislados, pero todavía ven el disco del host: tu directorio de trabajo, `/home`, `/etc/passwd`. En esta etapa le das al contenedor una raíz propia: un tmpfs con lo mínimo para ejecutar programas, al que cambias con `pivot_root` antes de desmontar la raíz anterior.

## Modelo mental

Un contenedor de Docker arranca sobre el sistema de ficheros de su imagen. Aquí no hay imágenes descargadas ni registro, así que la «imagen base» sale del host: sus directorios de programas y bibliotecas (`/usr`, `/bin`, `/lib`...) se montan **de solo lectura** dentro de una raíz nueva, igual que una capa inferior que nadie puede modificar. Todo lo demás es nuevo y vive en memoria (tmpfs), así que desaparece con el contenedor.

Dos llamadas hacen casi todo el trabajo:

- [mount(2)](https://man7.org/linux/man-pages/man2/mount.2.html "Monta un sistema de ficheros o, con MS_BIND, hace visible un directorio en otra ruta") monta tmpfs, proc y bind mounts. Un _bind mount_ (`MS_BIND`, con `MS_REC` para incluir submontajes) muestra un directorio existente en otra ruta. Para hacerlo de solo lectura hay que **remontarlo**: `MS_BIND | MS_REMOUNT | MS_RDONLY`.
- [pivot_root(2)](https://man7.org/linux/man-pages/man2/pivot_root.2.html "Cambia la raíz del mount namespace y deja la anterior montada en otra ruta") convierte la raíz nueva en `/` del mount namespace y deja la anterior colgada en otra ruta, desde donde la desmontas con `umount2(..., MNT_DETACH)`. A diferencia de `chroot`, no queda ningún camino de vuelta a la raíz vieja.

```mermaid
---
title: Orden de construcción de la raíz
---
flowchart TD
  a[montajes privados en /] --> b[tmpfs en un directorio temporal]
  b --> c[esqueleto: dev etc proc root sys tmp]
  c --> d[directorios del sistema: symlink o bind de solo lectura]
  d --> e[proc nuevo, /dev mínimo y tmpfs en /tmp]
  e --> f[pivot_root y umount2 de la raíz vieja]
  f --> g[chdir a / y execve]
```

## Contrato

Todo lo anterior se mantiene. El comando ahora arranca en una raíz nueva:

- `/` es un tmpfs nuevo con modo `0755` y el directorio de trabajo es `/`.
- En `/` hay exactamente: `dev`, `etc` (vacío, `0755`), `proc`, `root` (vacío, `0700`), `sys` (vacío, `0755`) y `tmp`, más los directorios del sistema.
- **Directorios del sistema.** Para cada nombre de `bin`, `sbin`, `lib`, `lib32`, `lib64`, `libx32` y `usr` que exista en el host: si en el host es un enlace simbólico, crea el mismo enlace (mismo destino, por ejemplo `bin -> usr/bin`); si es un directorio, móntalo con un bind recursivo **de solo lectura**. Si no existe, no lo crees.
- `/proc` es un procfs nuevo del PID namespace del contenedor.
- `/dev` es un tmpfs (`0755`) que contiene solo `full`, `null`, `random`, `urandom` y `zero`, montados con bind desde los dispositivos del host, y los enlaces `fd -> /proc/self/fd`, `stdin -> /proc/self/fd/0`, `stdout -> /proc/self/fd/1` y `stderr -> /proc/self/fd/2`.
- `/tmp` es un tmpfs con modo `1777`.
- Después de `pivot_root`, la raíz anterior está desmontada: en `/proc/self/mountinfo` solo quedan `/`, los directorios del sistema, `/proc`, `/dev`, los cinco dispositivos y `/tmp` (las etapas siguientes añaden volúmenes y montajes bajo `/sys` y `/proc`).
- Nada del host fuera de esos directorios es accesible. Lo que el contenedor escriba en `/` o en `/tmp` desaparece cuando termina.

Dónde preparas la raíz antes de `pivot_root` es decisión tuya; si creas un directorio en el host para montarla, bórralo al terminar el contenedor.

## Ejemplos

```sh
mycontainer run -- ls -a / > raw
grep -v -x -e . -e .. -e bin -e sbin -e lib -e lib32 -e lib64 -e libx32 -e usr raw
```

```text
dev
etc
proc
root
sys
tmp
```

La prueba quita los directorios del sistema porque dependen del host (en Debian, `bin`, `lib` y `sbin` son enlaces a `usr`).

```sh
mycontainer run -- sh -c 'for d in /usr /bin; do if mkdir "$d/.mycontainer-probe" 2>/dev/null; then rmdir "$d/.mycontainer-probe"; echo "$d writable"; else echo "$d read-only"; fi; done'
mycontainer run -- ls /dev
```

```text
/usr read-only
/bin read-only
fd
full
null
random
stderr
stdin
stdout
urandom
zero
```

Para comprobar que la raíz vieja ya no está, la prueba lista los puntos de montaje (quinto campo de `mountinfo`), sin los directorios del sistema ni los submontajes de `/proc` y `/sys`:

```sh
mycontainer run -- cat /proc/self/mountinfo > mountinfo
cut -d' ' -f5 mountinfo | grep -v -e '^/bin' -e '^/sbin' -e '^/lib' -e '^/usr' -e '^/proc/' -e '^/sys/' | sort
```

```text
/
/dev
/dev/full
/dev/null
/dev/random
/dev/urandom
/dev/zero
/proc
/tmp
```

## Casos límite

- **El `umask`.** `mkdir(ruta, 01777)` con un `umask` de `022` crea `1755`. Ajusta el modo con `chmod` después de crear, o pasa `mode=` en las opciones de tmpfs.
- **Banderas bloqueadas.** Dentro de un user namespace, los montajes heredados del host tienen bloqueadas banderas como `nosuid`, `nodev` o `noexec`. Un remontaje de solo lectura que intente quitarlas falla con `EPERM`: lee las banderas actuales con [statvfs(3)](https://man7.org/linux/man-pages/man3/statvfs.3.html "Devuelve, entre otras cosas, las banderas de montaje de una ruta") y vuelve a pasarlas junto con `MS_RDONLY`.
- **`proc` antes de soltar la raíz.** El kernel solo deja montar un procfs dentro de un user namespace si ya hay otro visible por completo en el mount namespace. Monta el `proc` nuevo antes de desmontar la raíz vieja.
- **Requisitos de `pivot_root`.** La raíz nueva debe ser un punto de montaje (por eso es un tmpfs) y no puede estar compartida (por eso los montajes son privados desde la primera etapa). El truco `pivot_root(".", ".")`, con el directorio de trabajo en la raíz nueva, apila la vieja encima y te ahorra crear un directorio para ella; luego `umount2(".", MNT_DETACH)`.
- **Dispositivos.** No puedes crear nodos con `mknod` dentro de un user namespace: crea archivos vacíos y monta encima, con bind, los del host.

## Cómo implementarlo

1. En el hijo, tras los montajes privados, monta un tmpfs en el directorio que elijas.
2. Crea el esqueleto con sus modos y replica los directorios del sistema ([mount](ref:mount "Montar tmpfs, proc y bind mounts") con `MS_BIND | MS_REC`, y luego el remontaje de solo lectura).
3. Monta `proc`, el tmpfs de `/dev` con sus cinco binds y enlaces, y el tmpfs de `/tmp`.
4. Cambia de raíz con [pivot_root](ref:pivot-root "Cambiar la raíz del mount namespace"), desmonta la vieja y haz `chdir("/")`.
5. Ejecuta el comando como antes.

- **C**: glibc no trae `pivot_root`: usa `syscall(SYS_pivot_root, ".", ".")`.
- **Go**: `syscall.Mount`, `syscall.PivotRoot`, `syscall.Unmount(".", syscall.MNT_DETACH)`; `syscall.Statfs` devuelve las banderas en `Flags`. Crea los directorios con `os.Mkdir` y ajusta el modo con `os.Chmod` (incluido `os.ModeSticky` para `/tmp`).
- **Rust**: declara `mount`, `umount2` y `syscall` en tu bloque `extern "C"` y usa `CString` para las rutas. `SYS_pivot_root` es 155 en x86_64 y 41 en aarch64. `std::fs::set_permissions` con `Permissions::from_mode` ajusta los modos.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
printf 'secret\n' > marker
mycontainer run -- sh -c 'pwd; ls /; ls /dev; cat "$1/marker" 2>/dev/null || echo "workspace hidden"' sh "$PWD"
EOF
sh harness/run.sh < escenario.sh
```

## Depuración

- `mount proc: Operation not permitted`: montaste `proc` después de desmontar la raíz vieja, o el host tiene rutas de `/proc` enmascaradas (el arnés lo avisa).
- `remount ro: Operation not permitted`: perdiste una bandera bloqueada; vuelve a pasar las de `statvfs`.
- `pivot_root: Invalid argument`: la raíz nueva no es un punto de montaje, o algún montaje sigue compartido.
- `/tmp` aparece como `drwxr-xr-t`: lo creaste con `mkdir` y el `umask` se comió permisos, en lugar de montar ahí un tmpfs con `mode=1777`.
- `old-root-unmounted` muestra rutas como `/.oldroot/...`: olvidaste el `umount2`.
- `sh: not found` dentro del contenedor: faltan los directorios del sistema, o replicaste `bin -> usr/bin` como directorio vacío.

## Criterios de aceptación

- `/` contiene `dev`, `etc`, `proc`, `root`, `sys`, `tmp` y los directorios del sistema.
- El directorio de trabajo y otros archivos del host no son accesibles.
- Los directorios del sistema del host son de solo lectura.
- `/` y `/tmp` se pueden escribir y desaparecen con el contenedor.
- `/etc` tiene `0755`, `/root` `0700` y `/tmp` `1777`.
- `/dev` tiene `full`, `null`, `random`, `urandom`, `zero` y los enlaces `fd`.
- `/proc` está montado en la nueva raíz y el directorio de trabajo es `/`.
- Tras `pivot_root` solo quedan los montajes del contenedor.
