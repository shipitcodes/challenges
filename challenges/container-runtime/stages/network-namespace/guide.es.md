Hasta ahora el contenedor comparte la red del host: ve sus interfaces y puede hablar con cualquier servicio escuchando en el `127.0.0.1` del host. En esta etapa le das su propio network namespace y decides, con `--net`, qué red tiene.

## Modelo mental

Un [network namespace](https://man7.org/linux/man-pages/man7/network_namespaces.7.html "Copia aislada de la pila de red: interfaces, direcciones, rutas, sockets y /proc/net") es una pila de red completa y separada: interfaces, direcciones, tablas de rutas, sockets, reglas de firewall y el contenido de `/proc/net`. Uno nuevo trae una sola interfaz, `lo`, **apagada**: sin ella, ni siquiera `127.0.0.1` funciona dentro.

Conectar un contenedor con el exterior requiere un par `veth` y un bridge en el namespace del host, y crearlos exige privilegios de red en el host. Los runtimes sin root (Podman, Docker rootless) lo resuelven con una pila de red en espacio de usuario (slirp4netns o pasta). Eso queda fuera de este reto: aquí implementas los tres modos que no necesitan privilegios fuera del contenedor.

```mermaid
---
title: Modos de --net
---
flowchart LR
  none["--net none (por omisión): namespace nuevo, lo apagada"]
  loopback["--net loopback: namespace nuevo, lo encendida con 127.0.0.1"]
  host["--net host: sin namespace nuevo, la red del host"]
```

Encender `lo` es poner la bandera `IFF_UP` en la interfaz. Al hacerlo, el kernel le asigna `127.0.0.1/8` y crea sus rutas locales, que se ven en `/proc/net/fib_trie`. La forma más corta es la `ioctl` `SIOCSIFFLAGS` descrita en [netdevice(7)](https://man7.org/linux/man-pages/man7/netdevice.7.html "Leer y cambiar las banderas de una interfaz con SIOCGIFFLAGS y SIOCSIFFLAGS"); también se puede con netlink.

## Contrato

Todo lo anterior se mantiene. Se añade `--net MODO`:

- `none` (por omisión): el contenedor tiene un network namespace nuevo con solo `lo`, apagada y sin direcciones.
- `loopback`: namespace nuevo y `lo` encendida, así que `127.0.0.1` es una dirección local del contenedor.
- `host`: no se crea network namespace; el contenedor ve exactamente las interfaces del host.
- Cualquier otro valor, o `--net` sin valor, termina con 125 y `error:`.

`lo` se enciende desde dentro del contenedor, antes de reducir privilegios: el proceso es root en el user namespace que es dueño del network namespace nuevo, así que tiene `CAP_NET_ADMIN` sobre él.

## Ejemplos

`/proc/net/dev` lista las interfaces del namespace de quien lo lee; sus dos primeras líneas son encabezados:

```sh
mycontainer run -- cat /proc/net/dev > dev.txt
tail -n +3 dev.txt | cut -d: -f1 | tr -d ' '
```

```text
lo
```

```sh
mycontainer run -- sh -c 'if grep -q "127.0.0.1" /proc/net/fib_trie; then echo "127.0.0.1 configured"; else echo "no 127.0.0.1"; fi'
mycontainer run --net loopback -- sh -c 'if grep -q "127.0.0.1" /proc/net/fib_trie; then echo "127.0.0.1 configured"; else echo "no 127.0.0.1"; fi'
```

```text
no 127.0.0.1
127.0.0.1 configured
```

La identidad del namespace se compara con la del host, como en la primera etapa:

```sh
host=$(ls -l /proc/self/ns/net | cut -d'>' -f2)
for mode in none loopback host; do
  mycontainer run --net "$mode" -- ls -l /proc/self/ns/net > raw
  if [ "$(cut -d'>' -f2 raw)" = "$host" ]; then echo "$mode: shared with host"; else echo "$mode: new"; fi
done
```

```text
none: new
loopback: new
host: shared with host
```

## Casos límite

- Con `--net host` el contenedor no recibe `CAP_NET_ADMIN` sobre la red del host: esa red pertenece al user namespace inicial, no al del contenedor. Ver no es lo mismo que poder modificar.
- `lo` hay que encenderla en el namespace del contenedor, no en el del padre: hazlo en el hijo.
- Sin `CLONE_NEWNET` en el `clone`, `--net none` y `--net loopback` serían iguales a `host`: compruébalo con la prueba de identidad.
- `none` no crea interfaces ni toca `lo`: deja el namespace como lo creó el kernel.

## Cómo implementarlo

1. Valida `--net` al analizar las opciones.
2. Añade `CLONE_NEWNET` a las banderas del `clone` salvo con `host`.
3. En el hijo, con `loopback`: abre un socket `AF_INET`/`SOCK_DGRAM`, lee las banderas de `"lo"` con `SIOCGIFFLAGS`, añade `IFF_UP` y [escríbelas](ref:interface-flags "Cambiar las banderas de una interfaz con ioctl") con `SIOCSIFFLAGS`. La estructura `ifreq` empieza con el nombre de la interfaz en 16 bytes, seguido de una unión de 24 bytes cuyos primeros 2 bytes son las banderas.

- **C**: `struct ifreq` y las constantes vienen en `<net/if.h>` y `<sys/ioctl.h>`.
- **Go**: `syscall.Socket` y `syscall.Syscall(syscall.SYS_IOCTL, ...)` con una estructura propia de 40 bytes (`[16]byte` para el nombre, `uint16` para las banderas y relleno); `syscall.SIOCGIFFLAGS`, `syscall.SIOCSIFFLAGS` e `syscall.IFF_UP` ya existen.
- **Rust**: declara `socket` e `ioctl` en tu bloque `extern "C"`; un `[u8; 40]` sirve como `ifreq`, con las banderas en el desplazamiento 16 (orden little-endian en x86_64 y aarch64). `SIOCGIFFLAGS` es `0x8913` y `SIOCSIFFLAGS` es `0x8914`.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --net loopback -- sh -c 'cat /proc/net/dev; grep -c 127.0.0.1 /proc/net/fib_trie'
mycontainer run --net host -- cat /proc/net/dev
EOF
sh harness/run.sh < escenario.sh
```

## Depuración

- Aparecen `eth0` u otras interfaces sin `--net host`: falta `CLONE_NEWNET`.
- `SIOCSIFFLAGS: Operation not permitted`: lo intentaste en el padre (namespace del host) o después de reducir las capabilities.
- `no 127.0.0.1` con `--net loopback`: leíste las banderas de otra interfaz (nombre mal copiado en `ifreq`) o no las volviste a escribir.
- `host: new`: creas el network namespace aunque el modo sea `host`.

## Criterios de aceptación

- El contenedor solo tiene la interfaz `lo`.
- Por omisión (`--net none`), `lo` queda abajo y sin `127.0.0.1`.
- `--net loopback` levanta `lo` con `127.0.0.1`.
- `none` y `loopback` crean un namespace de red; `host` comparte el del host.
- `--net host` muestra exactamente las interfaces del host.
- Un modo de `--net` desconocido termina con 125.
