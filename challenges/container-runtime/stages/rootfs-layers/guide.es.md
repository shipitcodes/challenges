Tu contenedor ya tiene una raíz propia, pero vacía: solo los programas del host en solo lectura. Una imagen real añade sus propios archivos en **capas**, y los datos que deben sobrevivir al contenedor entran por **volúmenes**. En esta etapa implementas las dos cosas.

## Modelo mental

Una imagen OCI (la de Docker) es una lista ordenada de capas. Cada capa es un árbol de archivos con los cambios respecto a la anterior: archivos nuevos, archivos reemplazados y archivos borrados. Un borrado no se puede expresar «con un archivo que no está», así que la [especificación de capas OCI](https://github.com/opencontainers/image-spec/blob/main/layer.md#whiteouts "Define cómo una capa borra archivos de las inferiores con marcas .wh.") usa **whiteouts**:

- `.wh.NOMBRE` en un directorio borra `NOMBRE` de las capas inferiores.
- `.wh..wh..opq` en un directorio lo vuelve **opaco**: oculta todo lo que las capas inferiores tenían dentro, y solo queda lo que trae esta capa.

Docker suele combinar las capas con overlayfs. Aquí lo haces más simple y portable: **copias** cada capa, en orden, dentro del tmpfs de la raíz. Las capas son directorios ya extraídos (no archivos tar): las pruebas los crean con `mkdir` y `printf`.

```mermaid
---
title: Cómo se combinan las capas
---
flowchart BT
  base["base: /usr, /bin... del host (solo lectura)"] --> l1["--layer l1: etc/version = v1, etc/a"]
  l1 --> l2["--layer l2: etc/version = v2, etc/.wh.a"]
  l2 --> root["raíz final: etc/version = v2 (sin etc/a)"]
  vol["--volume datos:/data"] -.->|se monta encima al final| root
```

Un volumen es otra cosa: un bind mount de un directorio del host dentro del contenedor. No se copia; lo que el contenedor escribe ahí aparece en el host.

## Contrato

**`--layer DIR`** (se puede repetir). `DIR` es un directorio existente (las rutas relativas se resuelven desde el directorio de trabajo de `mycontainer`). Las capas se aplican en el orden de la línea de comandos, la primera abajo, después del esqueleto y de los directorios del sistema y antes de montar `/proc`, `/dev`, `/tmp` y los volúmenes. Para cada directorio de la capa, recorrido de arriba hacia abajo:

1. Si contiene `.wh..wh..opq`, borra todo el contenido que ese directorio ya tenía en la raíz.
2. Por cada `.wh.NOMBRE`, borra `NOMBRE` de la raíz (sea archivo, enlace o directorio completo); si no existe, no pasa nada.
3. Copia el resto de entradas. Las marcas nunca se copian y, como se aplican primero, solo afectan a capas anteriores.

Reglas de copia:

- **Directorio**: se crea si falta; si en su lugar había otra cosa, se reemplaza. Toma los permisos de la capa.
- **Archivo regular**: reemplaza lo que hubiera; copia contenido y permisos (`rwx` de usuario, grupo y otros).
- **Enlace simbólico**: reemplaza lo que hubiera y apunta al mismo destino, sin seguirlo.
- Cualquier otro tipo (FIFO, socket, dispositivo) es un error.
- Todo queda con dueño root dentro del contenedor. Las fechas no forman parte del contrato.
- El directorio de la capa en el host nunca se modifica.

Una capa no puede tocar los nombres reservados de la raíz: `bin`, `sbin`, `lib`, `lib32`, `lib64`, `libx32`, `usr`, `dev`, `proc`, `sys` y `tmp`. Una entrada o un whiteout con esos nombres en la raíz de la capa, o un `.wh..wh..opq` en la raíz de la capa, es un error.

**`--volume HOST:RUTA[:ro]`** (se puede repetir).

- `HOST` es un directorio existente (relativo al directorio de trabajo de `mycontainer`) y no contiene `:`.
- `RUTA` es absoluta, distinta de `/`, sin componentes vacíos, `.` ni `..`, y su primer componente no es un nombre reservado.
- El único sufijo válido es `:ro`.
- Se monta con un bind recursivo después de las capas (oculta lo que una capa tuviera en esa ruta); si `RUTA` no existe se crea, con sus padres. Sin sufijo es de lectura y escritura; con `:ro`, de solo lectura.

Cualquier capa o volumen inválido termina con 125 y `error:` en stderr, sin ejecutar el comando.

## Ejemplos

```sh
mkdir -p l1/etc l2/etc
printf 'v1\n' > l1/etc/version
printf 'only in l1\n' > l1/etc/a
printf 'v2\n' > l2/etc/version
printf 'only in l2\n' > l2/etc/b
mycontainer run --layer l1 --layer l2 -- sh -c 'cat /etc/version; ls /etc'
mycontainer run --layer l2 --layer l1 -- cat /etc/version
```

```text
v2
a
b
version
v1
```

Un directorio opaco oculta lo de abajo, pero conserva lo que trae su propia capa:

```sh
mkdir -p l1/srv/www l2/srv/www
printf 'old\n' > l1/srv/www/old.html
printf 'keep\n' > l1/srv/keep
: > l2/srv/www/.wh..wh..opq
printf 'new\n' > l2/srv/www/index.html
mycontainer run --layer l1 --layer l2 -- find /srv > found
sort found
```

```text
/srv
/srv/keep
/srv/www
/srv/www/index.html
```

Un volumen comparte datos con el host; con `:ro` el contenedor no puede escribir:

```sh
mkdir data ro
printf 'from host\n' > data/in.txt
mycontainer run --volume "$PWD/data:/data" -- sh -c 'cat /data/in.txt; echo "from container" > /data/out.txt'
cat data/out.txt
mycontainer run --volume "$PWD/ro:/data:ro" -- sh -c 'if echo x > /data/new 2>/dev/null; then echo writable; else echo read-only; fi'
```

```text
from host
from container
read-only
```

## Casos límite

- El orden importa también dentro de una capa: si una capa trae `.wh.x` y `x`, el resultado tiene la `x` de esa capa.
- Un archivo de una capa inferior puede convertirse en directorio en una superior, y un directorio en enlace simbólico: borra la entrada anterior completa antes de crear la nueva.
- Ajusta los permisos con `chmod` después de crear cada archivo o directorio: el `umask` no debe alterarlos.
- Los volúmenes se montan después de copiar las capas, así que lo que una capa ponga en `/data` queda oculto bajo `--volume ...:/data`.
- Valida capas y volúmenes antes de crear el contenedor: los errores de uso no deben dejar procesos a medias.

## Cómo implementarlo

1. Al analizar las opciones, convierte cada `DIR` y cada `HOST` en ruta absoluta y comprueba que sean directorios: después del `pivot_root` ya no podrás verlos.
2. Escribe una función recursiva `aplicar(origen, destino, es_raíz)` que siga los tres pasos de arriba. [Leer directorios](ref:read-dir "Enumerar las entradas de un directorio") y [leer enlaces](ref:read-link "Obtener el destino de un enlace simbólico sin seguirlo") con `lstat`, no con `stat`, para no seguir enlaces.
3. Llámala por cada capa sobre el tmpfs de la raíz.
4. Al final de la construcción, para cada volumen: crea la ruta y monta con `MS_BIND | MS_REC`; con `:ro`, remonta de solo lectura conservando las banderas bloqueadas, como en la etapa anterior.

- **C**: `opendir`/`readdir`, `lstat`, `readlink`/`symlink`, y copia con `read`/`write`. Ojo con las variables grandes en la pila si usas `clone()`: la pila del hijo es la que tú reservaste.
- **Go**: `os.ReadDir`, `os.Lstat`, `os.Readlink`, `os.Symlink`, `os.RemoveAll` y `os.WriteFile` seguido de `os.Chmod`.
- **Rust**: `std::fs::read_dir`, `symlink_metadata`, `read_link`, `std::os::unix::fs::symlink`, `remove_dir_all`, `copy` y `set_permissions`.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mkdir -p base/etc base/app
printf 'NAME=demo\n' > base/etc/os-release
printf '#!/bin/sh\necho "hello from the image"\n' > base/app/hello
chmod 755 base/app/hello
mycontainer run --layer base -- sh -c 'cat /etc/os-release; /app/hello'
EOF
sh harness/run.sh < escenario.sh
```

## Depuración

- `.wh.a` aparece dentro del contenedor: copiaste las marcas en lugar de interpretarlas.
- El whiteout borra el archivo de su propia capa: aplicaste las marcas después de copiar.
- `/app/hello: Permission denied`: perdiste el bit de ejecución (el `umask` o una copia sin permisos).
- El archivo de la capa cambió en el host: montaste la capa con bind en lugar de copiarla.
- `layer is not a directory` con una ruta relativa válida: resolviste la ruta después de cambiar de directorio.
- Un volumen `:ro` deja escribir: el bind se hizo, pero faltó el remontaje de solo lectura.

## Criterios de aceptación

- Los archivos y programas de una capa aparecen en el contenedor.
- Las capas posteriores sobrescriben a las anteriores; el resto se combina.
- Un whiteout `.wh.NOMBRE` borra `NOMBRE` de las capas inferiores.
- Un whiteout elimina un directorio completo y una capa posterior puede recrearlo.
- Un marcador opaco oculta el contenido inferior solo de su directorio.
- Una entrada superior reemplaza a una inferior de otro tipo.
- Se conservan los permisos y los enlaces simbólicos.
- Los cambios dentro del contenedor no modifican la capa en el host.
- `--volume` comparte un directorio del host en lectura y escritura.
- Un volumen `:ro` es de solo lectura y oculta el contenido de la capa en su ruta.
- Capas y volúmenes no válidos terminan con 125.
