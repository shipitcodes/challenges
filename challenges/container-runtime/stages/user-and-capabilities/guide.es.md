Tu runtime ya aísla, arma la raíz, pone límites y separa la red. Queda la pregunta de seguridad: ¿qué puede hacer el root del contenedor? En esta etapa reduces sus capabilities al conjunto de Docker, impides que gane privilegios nuevos, proteges `/proc/sys` y compruebas con archivos reales que root dentro eres tú fuera.

## Modelo mental

Las [capabilities](https://man7.org/linux/man-pages/man7/capabilities.7.html "Dividen los poderes de root en unas 40 unidades independientes") parten el poder de root en unidades: `CAP_CHOWN`, `CAP_NET_ADMIN`, `CAP_SYS_ADMIN`... Cada proceso tiene cinco conjuntos, visibles en `/proc/self/status`:

- `CapEff` (efectivas): las que el kernel comprueba ahora.
- `CapPrm` (permitidas): el techo de las efectivas.
- `CapInh` y `CapAmb` (heredables y ambientales): las que pueden pasar a un programa nuevo con `execve`.
- `CapBnd` (_bounding set_): el límite absoluto de lo que el proceso y sus descendientes pueden llegar a tener.

Tu contenedor es root en su user namespace y, hasta ahora, tiene **todas** las capabilities. Pero solo valen para recursos de ese namespace (sus montajes, su red, su hostname), nunca para el host: por eso puede montar un tmpfs propio y no puede cargar módulos del kernel. Aun así, cada capability abre código del kernel que un atacante podría usar, así que Docker deja solo 14.

Al hacer `execve` como UID 0, el kernel trata al programa como si tuviera todas las capabilities de archivo, limitadas por el _bounding set_. Así que basta con reducir el bounding set: el comando arranca con `CapPrm` = `CapEff` = `CapBnd`. Además, [no_new_privs](https://docs.kernel.org/userspace-api/no_new_privs.html "Bandera que impide que execve conceda privilegios nuevos mediante setuid o capabilities de archivo") impide que un ejecutable setuid o con capabilities de archivo dé más privilegios después.

Sobre los usuarios: con el mapa `0 U 1`, lo que root crea dentro pertenece a tu UID en el host, y tus archivos se ven como de root dentro. Si ejecutas `mycontainer` como root, U es 0 y el root del contenedor _es_ el root del host frente a los permisos de archivos (aunque sin capabilities en el host). Los runtimes reales lo evitan con rangos subordinados (`/etc/subuid` y `newuidmap`); aquí no hace falta, pero por eso `/proc/sys`, cuyos parámetros son en su mayoría globales, queda de solo lectura.

## Contrato

Todo lo anterior se mantiene. Antes de ejecutar el comando (con y sin `--init`):

- El comando arranca con `CapInh` = 0, `CapAmb` = 0 y `CapPrm` = `CapEff` = `CapBnd` = S, y con `NoNewPrivs` = 1.
- Por omisión, S es el conjunto de Docker: `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `FSETID`, `KILL`, `SETGID`, `SETUID`, `SETPCAP`, `NET_BIND_SERVICE`, `NET_RAW`, `SYS_CHROOT`, `MKNOD`, `AUDIT_WRITE` y `SETFCAP`, es decir, `00000000a80425fb`.
- `--cap-add NOMBRE` y `--cap-drop NOMBRE` se pueden repetir. `NOMBRE` es una de las 41 capabilities de `CAP_CHOWN` (0) a `CAP_CHECKPOINT_RESTORE` (40), sin distinguir mayúsculas, con o sin el prefijo `CAP_`, o `ALL`. Cualquier otro nombre, o la opción sin valor, termina con 125.
- Cálculo, sin importar el orden en la línea de comandos:
  1. S empieza como el conjunto por omisión;
  2. si hay algún `--cap-drop ALL`, S queda vacío;
  3. si hay algún `--cap-add ALL`, S pasa a tener todas las capabilities que conoce el kernel (de 0 a `/proc/sys/kernel/cap_last_cap`);
  4. se quitan las de cada `--cap-drop` con nombre;
  5. se añaden las de cada `--cap-add` con nombre.
     Las capabilities que el kernel no conoce se ignoran.
- `/proc/sys` es de solo lectura dentro del contenedor.

Los valores hexadecimales son máscaras de bits: la capability número n vale 2ⁿ. Por ejemplo, quitar `CHOWN` (bit 0) y `NET_RAW` (bit 13) y añadir `NET_ADMIN` (bit 12) a `a80425fb` da `a80415fa`.

## Ejemplos

```sh
mycontainer run -- grep -e '^Cap' -e '^NoNewPrivs' /proc/self/status
```

```text
CapInh:	0000000000000000
CapPrm:	00000000a80425fb
CapEff:	00000000a80425fb
CapBnd:	00000000a80425fb
CapAmb:	0000000000000000
NoNewPrivs:	1
```

```sh
mycontainer run --cap-drop CHOWN --cap-drop net_raw --cap-add NET_ADMIN -- grep '^CapEff' /proc/self/status
mycontainer run --cap-drop all --cap-add CAP_KILL --cap-add sys_chroot -- grep '^CapBnd' /proc/self/status
```

```text
CapEff:	00000000a80415fa
CapBnd:	0000000000040020
```

Las capabilities se notan en lo que el proceso puede hacer. Root lee un archivo con modo `000` gracias a `CAP_DAC_OVERRIDE`, y montar necesita `CAP_SYS_ADMIN`, que no está en el conjunto por omisión:

```sh
mycontainer run --cap-drop DAC_OVERRIDE -- sh -c 'echo secret > /tmp/f; chmod 000 /tmp/f; if cat /tmp/f > /dev/null 2>&1; then echo "root reads it"; else echo "permission denied"; fi'
mycontainer run -- sh -c 'if mount -t tmpfs none /tmp 2>/dev/null; then echo "mount allowed"; else echo "mount denied"; fi'
mycontainer run --cap-add SYS_ADMIN -- sh -c 'if mount -t tmpfs none /tmp 2>/dev/null; then echo "mount allowed"; else echo "mount denied"; fi'
```

```text
permission denied
mount denied
mount allowed
```

Root dentro, tú fuera, a través de un volumen:

```sh
mkdir out
printf 'mine\n' > out/host-file
mycontainer run --volume "$PWD/out:/out" -- sh -c 'id -u; echo hi > /out/from-container; find /out/host-file -user 0 -group 0'
find out/from-container -user "$(id -u)" -group "$(id -g)"
```

```text
0
/out/host-file
out/from-container
```

La última prueba de la etapa junta todo: `--init`, hostname, una capa con un programa, un volumen, los tres límites, `--net loopback` y `--cap-drop ALL` en un mismo contenedor.

## Casos límite

- **Orden.** Reduce las capabilities al final, justo antes del `execve`: montar, cambiar de raíz y encender `lo` necesitan `CAP_SYS_ADMIN` y `CAP_NET_ADMIN`. Para quitar capabilities del bounding set hace falta `CAP_SETPCAP`, que todavía tienes.
- **Con `--init`**, reduce las capabilities antes de crear al comando para que las herede; el init no necesita más.
- `--cap-add ALL --cap-drop SYS_ADMIN` deja todas menos `SYS_ADMIN`; `--cap-drop ALL --cap-add KILL` deja solo `KILL`.
- `CAP_` solo, sin nombre, es un nombre desconocido.
- `/proc/sys` de solo lectura no impide leerlo: `cat /proc/sys/kernel/hostname` sigue funcionando.

## Cómo implementarlo

1. Al analizar las opciones, convierte los nombres en números con una tabla de 41 entradas (las de [capabilities(7)](https://man7.org/linux/man-pages/man7/capabilities.7.html "Lista y número de cada capability")) y guarda las máscaras de adiciones y bajas.
2. Antes de `pivot_root`, monta `/proc/sys` del nuevo `/proc` sobre sí mismo con un bind y remóntalo de solo lectura.
3. Justo antes del `execve` (o del `fork` del comando con `--init`):
   - lee `cap_last_cap` y calcula S;
   - por cada capability de 0 a `cap_last_cap` que no esté en S, [prctl](ref:prctl "Cambiar el bounding set, las capabilities ambientales y no_new_privs")`(PR_CAPBSET_DROP, n)`;
   - vacía las ambientales con `prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL)`;
   - con [capset](ref:capset "Fijar las capabilities efectivas, permitidas y heredables del hilo") pon efectivas y permitidas en S y heredables en 0;
   - activa `prctl(PR_SET_NO_NEW_PRIVS, 1)`.

Constantes útiles: `PR_CAPBSET_DROP` = 24, `PR_SET_NO_NEW_PRIVS` = 38, `PR_CAP_AMBIENT` = 47 con `PR_CAP_AMBIENT_CLEAR_ALL` = 4, y la versión 3 de la cabecera de `capset` = `0x20080522`, que usa dos palabras de 32 bits por conjunto (bits 0–31 y 32–63).

- **C**: `prctl` está en `<sys/prctl.h>`; las estructuras de `capset` (`__user_cap_header_struct` y `__user_cap_data_struct`) en `<linux/capability.h>`; llama a `syscall(SYS_capset, &cabecera, datos)`.
- **Go**: no hay envoltorios; usa `syscall.RawSyscall6(syscall.SYS_PRCTL, ...)` y `syscall.RawSyscall(syscall.SYS_CAPSET, ...)` con estructuras propias. Las capabilities son **por hilo**: hazlo en el hilo fijado con `runtime.LockOSThread()`, el mismo que llama a `syscall.Exec` o que crea al comando con `--init`.
- **Rust**: declara `prctl` (variádica) y `syscall` en tu bloque `extern "C"`. `SYS_capset` es 126 en x86_64 y 91 en aarch64; la cabecera son dos `u32` y los datos seis `u32` (efectivas, permitidas y heredables de la palabra baja, y luego de la alta).

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --cap-drop ALL --cap-add NET_BIND_SERVICE -- grep -e '^Cap' -e '^NoNewPrivs' /proc/self/status
mycontainer run --init --cap-drop ALL -- grep '^CapEff' /proc/self/status
EOF
sh harness/run.sh < escenario.sh
```

## Depuración

- `CapEff` es `000001ffffffffff`: no tocaste el bounding set (o, en Go, lo hiciste en otro hilo).
- `CapBnd` correcto pero `CapEff` en 0: además de reducir el bounding set, vaciaste las permitidas antes del `execve` y `no_new_privs` impide recuperarlas; pon permitidas y efectivas en S.
- `PR_CAPBSET_DROP: Invalid argument`: recorriste números mayores que `cap_last_cap`.
- `pivot_root` o `mount` fallan con `EPERM` después de esta etapa: redujiste las capabilities demasiado pronto.
- `/proc/sys` aparece `rw`: falta el remontaje de solo lectura del bind.
- Con `--init`, el comando conserva todas las capabilities: las redujiste después de crearlo.

## Criterios de aceptación

- Por omisión el contenedor conserva 14 capabilities y activa `NoNewPrivs`.
- `--cap-add` y `--cap-drop` ajustan el conjunto, incluido `ALL`.
- Sin `CAP_DAC_OVERRIDE`, root no puede leer un archivo con modo `000`.
- Montar dentro requiere `--cap-add SYS_ADMIN`.
- `/proc/sys` es de solo lectura incluso con todas las capabilities.
- Tus archivos son de root dentro; los de root son tuyos fuera.
- El comando que inicia `--init` recibe el mismo conjunto reducido.
- Nombres de capability desconocidos terminan con 125.
- Todas las funciones juntas en un mismo contenedor.
