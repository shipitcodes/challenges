## Sobrevivir al final del proceso

Ya tienes una sesión de comandos exacta cuyos datos desaparecen cuando termina el proceso. A partir de esta etapa, **cada prueba ejecuta varias sesiones sobre el mismo directorio**: cada `kv data` es un proceso nuevo, así que lo que hizo la sesión anterior tiene que estar en disco. El primer paso clásico es un **write-ahead log** (WAL): antes de confirmar una mutación, se agrega a un log; al arrancar, el log se reproduce para reconstruir el estado en memoria.

```sh
kv data <<'EOF'
put city lima
EOF
kv data <<'EOF'
get city
EOF
```

```text
ok
value lima
```

## Arranque y directorio de datos

Cuando empieza una sesión, antes de leer cualquier comando:

1. Si `<dir>` no existe, créalo (un solo directorio; en las pruebas su padre siempre existe).
2. Si `<dir>/wal.log` no existe, créalo vacío.
3. Lee `wal.log` desde el principio y aplica cada registro en orden: un put asigna la clave y un delete la elimina. En esta etapa puedes suponer que el log está intacto; la siguiente se ocupa de los daños.

Así, `kv data </dev/null` deja un directorio `data` con exactamente un archivo vacío, `wal.log`. No crees otros archivos en el directorio: pruebas posteriores lo listan con `ls`.

## El formato de registro

`wal.log` es una secuencia de registros. Los enteros son de 32 bits sin signo en **little-endian**:

```text
offset  tamaño  campo
0       4       crc32 de los bytes 4 .. fin del registro
4       1       tipo: 1 = put, 2 = delete
5       4       longitud de la clave K
9       4       longitud del valor V (0 en un delete)
13      K       bytes de la clave
13+K    V       bytes del valor
```

Un registro ocupa `13 + K + V` bytes. Para `put a 1` los 15 bytes son:

```text
6b 8c af a3   crc32 de los 11 bytes siguientes
01            tipo put
01 00 00 00   K = 1
01 00 00 00   V = 1
61            "a"
31            "1"
```

y `delete key` es `4a 4c dd 7b 02 03 00 00 00 00 00 00 00 6b 65 79` (16 bytes). Sobrescribir no edita un registro viejo: agrega uno nuevo, y la reproducción aplica los registros en orden, así que gana el último.

### El checksum

El checksum es [CRC-32 IEEE](https://www.rfc-editor.org/rfc/rfc1952#section-8 "La CRC de gzip, zlib y Ethernet: polinomio reflejado 0xEDB88320, valor inicial y XOR final 0xFFFFFFFF"), la misma que calcula zlib. Go trae una [implementación](ref:crc32 "CRC-32 lista para usar con el polinomio IEEE") en su biblioteca estándar, `crc32.ChecksumIEEE`; el starter de Rust incluye `src/crc32.rs` con `crc32::checksum(&bytes)`, porque la biblioteca estándar de Rust no tiene una. Valor de comprobación: la CRC-32 de los bytes ASCII `123456789` es `0xcbf43926`. El checksum cubre el tipo, las dos longitudes, la clave y el valor, no sus propios cuatro bytes. En la siguiente etapa te servirá para detectar una escritura rota.

## La regla de escritura

Para cada `put` y `delete`, en este orden:

1. Agrega el registro completo a `wal.log` con una sola escritura.
2. Aplica el cambio al mapa en memoria.
3. Responde `ok`.

`get` y los comandos rechazados (comando desconocido, argumentos incorrectos) no escriben nada. Abre el log para agregar al final: nunca lo trunques al iniciar una sesión.

### Qué garantiza realmente una escritura

Cuando tu `write` regresa, los bytes están en la caché de páginas del sistema operativo: sobreviven a la muerte de **tu proceso**, que es lo que simulan estas pruebas. Todavía no sobreviven a un **corte de luz**: para eso hace falta [fsync](https://man7.org/linux/man-pages/man2/fsync.2.html "Bloquea hasta que los datos del archivo llegan al dispositivo de almacenamiento"), que es mucho más lento. Los motores de producción dejan elegir: por omisión LevelDB no sincroniza cada escritura y su opción `sync = true` sí lo hace; muchas bases agrupan varias escrituras por fsync (_group commit_). En este proyecto, [sincroniza](ref:fsync "Envía el contenido del archivo al dispositivo de almacenamiento") el WAL al menos una vez antes de que termine la sesión. Ninguna prueba puede cortar la luz, así que las pruebas revisan el orden y los bytes de tus escrituras, no el fsync en sí.

```mermaid
---
title: Camino de escritura
---
flowchart LR
  cmd[put o delete] --> wal[agregar registro a wal.log]
  wal --> mem[actualizar el mapa]
  mem --> ok[responder ok]
```

## Cómo implementarlo

- Abre el archivo para lectura y escritura, créalo si falta y colócate al final antes del primer registro. Las [opciones explícitas de apertura](ref:open-file "Abre un archivo con las banderas de lectura, escritura y creación que elijas") lo resuelven: `os.OpenFile` con `O_RDWR|O_CREATE` en Go, `OpenOptions` con `read`, `write` y `create` en Rust.
- Codifica los enteros con [funciones little-endian](ref:little-endian "Convierte un entero a sus bytes little-endian y de vuelta") en lugar de hacerlo a mano.
- Arma el registro en un búfer de bytes y escríbelo con una sola llamada. Aun así, un fallo a mitad de la escritura puede dejar en disco solo la primera parte del registro: la siguiente etapa le enseña a tu reproducción a notarlo.
- La reproducción puede leer todo el archivo en memoria; los archivos de este proyecto son pequeños.

## Cómo probar en tu máquina

Las pruebas reconstruyen los bytes esperados con escapes octales de `printf` y los comparan con [cmp](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/cmp.html "Compara dos archivos byte a byte; -s solo fija el código de salida"):

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
EOF
printf 'k\214\257\243\001\001\000\000\000\001\000\000\000a1' > want
cmp -s data/wal.log want && echo "wal.log same" || echo "wal.log different"
od -A d -t x1 data/wal.log
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

La línea de `od` es solo para ti: imprime cada byte en hexadecimal para compararlo con el formato de arriba.

## Pistas de depuración

- El valor desaparece tras reiniciar: abres el log con truncamiento o falta la reproducción.
- `wal.log different`: compara con `od`. Causas habituales: enteros big-endian, un checksum que también cubre su propio campo o longitudes contadas en caracteres en lugar de bytes.
- El archivo crece más de `13 + K + V`: también registras `get` o comandos fallidos.
- Un registro aparece dos veces: al arrancar volviste a escribir en el log los registros reproducidos.

## Criterios de aceptación

- Un put es visible desde un proceso nuevo.
- La primera sesión crea el directorio y un `wal.log` vacío.
- Un put agrega un registro exacto con checksum.
- Un delete agrega un registro de tipo 2 sin valor.
- Cada mutación agrega `13 + clave + valor` bytes, también al sobrescribir.
- La reproducción aplica los registros en orden y gana el último put.
- Un delete se reproduce después de reiniciar.
- `get` y los comandos rechazados no escriben en el WAL.
- Un valor vacío se registra con longitud 0 y se reproduce.
- Cada sesión agrega al mismo log.
