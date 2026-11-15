## Piezas más grandes que un bloque

Los torrents reales usan piezas de 256 KiB o más, pero los pares solo
responden peticiones de hasta **16 KiB** (16384 bytes): una pieza se descarga
como una serie de **bloques**. Esperar cada bloque antes de pedir el siguiente
desperdicia un viaje de ida y vuelta por bloque, así que los clientes mantienen
varias peticiones **en vuelo** (pipelining). En esta etapa `bt piece` descarga
piezas de cualquier tamaño con cinco peticiones en vuelo, se recupera de un
`choke` a mitad de la pieza y verifica su SHA-1 antes de aceptarla.

## Bloques y ventana de peticiones

- El bloque `k` de una pieza empieza en `inicio = k × 16384` y mide 16384
  bytes, salvo el último bloque de la pieza, que se queda con el resto. Una
  pieza de 131072 bytes tiene 8 bloques; una de 22528 bytes tiene bloques de
  16384 y 6144 bytes.
- Mantén **como máximo 5** peticiones en vuelo. Siempre que puedas enviar una
  petición, envía la del **bloque de menor desplazamiento** que no hayas
  recibido ni pedido.
- Rellena la ventana justo después de procesar cada mensaje `piece`, antes de
  leer el siguiente mensaje, y justo después de un `unchoke`.

```mermaid
---
title: Cinco peticiones en vuelo para una pieza de 8 bloques
---
sequenceDiagram
  participant bt as bt piece
  participant p as par
  bt->>p: request de los bloques 0, 1, 2, 3, 4
  p-->>bt: bloque 0
  bt->>p: request del bloque 5
  p-->>bt: bloque 1
  bt->>p: request del bloque 6
  p-->>bt: bloques 2 a 7 conforme llegan
  Note over bt: 8 bloques completos, SHA-1 revisado, SALIDA escrita
```

## Contrato

Todo lo de las etapas anteriores sigue vigente. Además:

- Cada mensaje `piece` trae índice, inicio y los bytes del bloque. Acéptalo
  solo si el índice es la pieza que estás descargando y el inicio corresponde a
  un bloque que pediste y aún no recibiste; copia el bloque en esa posición.
  Ignora cualquier otro mensaje `piece` (otro índice, un inicio que no pediste,
  un bloque que ya tienes). Los bloques pueden llegar en cualquier orden.
- Un bloque con el inicio correcto pero una longitud distinta de la que
  pediste es un error de protocolo: falla.
- Con `choke` se descartan todas las peticiones en vuelo. Después del siguiente
  `unchoke`, vuelve a pedir desde el bloque faltante más bajo, de 5 en 5 como
  máximo.
- Cuando estén todos los bloques, calcula el SHA-1 de la pieza completa y
  compáralo con sus 20 bytes en `pieces`. Si no coincide, falla con `error:` y
  no crees `SALIDA`. Escribe `SALIDA` solo cuando la pieza esté verificada.

Tu secuencia de peticiones queda totalmente determinada por las llegadas, así
que los pares con guion pueden revisarla byte a byte. Las pruebas usan piezas
de 131072 bytes (8 bloques), cuya última pieza mide 22528 bytes (2 bloques).

## Ejemplo

Un torrent de 132000 bytes formado por líneas de texto, con piezas de 131072
bytes. El par espera juntas las cinco primeras peticiones y luego una petición
nueva después de cada uno de los tres primeros bloques:

```sh
i=0
while [ $i -lt 12000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi132000e4:name9:lines.txt12:piece lengthi131072e6:pieces40:<\353\014\374\303/\343\036+X\347\234\232=\237{j\311\232\350\356\324o\311\237#43\214\037\301a\213\320\300\220\212II$e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > t.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-XX0100-example00000"
  send 00000002 05 c0
  expect 00000001 02
  send 00000001 01
  # five requests in flight
  expect 0000000d 06 00000000 00000000 00004000  0000000d 06 00000000 00004000 00004000  0000000d 06 00000000 00008000 00004000  0000000d 06 00000000 0000c000 00004000  0000000d 06 00000000 00010000 00004000
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000000 00014000 00004000   # block 0 arrived: request block 5
  send 00004009 07 00000000 00004000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00018000 00004000
  send 00004009 07 00000000 00008000
  send-file data.bin 32768 16384
  expect 0000000d 06 00000000 0001c000 00004000
  send 00004009 07 00000000 0000c000
  send-file data.bin 49152 16384
  send 00004009 07 00000000 00010000
  send-file data.bin 65536 16384
  send 00004009 07 00000000 00014000
  send-file data.bin 81920 16384
  send 00004009 07 00000000 00018000
  send-file data.bin 98304 16384
  send 00004009 07 00000000 0001c000
  send-file data.bin 114688 16384
EOF
swarm start swarm.txt
bt piece t.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
dd if=data.bin of=want0.bin bs=131072 count=1 2>/dev/null
swarm cmp want0.bin piece0.bin
```

stdout:

```text
piece 0: 131072 bytes
tcp a: script complete
piece0.bin: identical (131072 bytes)
```

## Cómo implementarlo

- Por pieza guarda: el búfer, qué bloques recibiste y cuáles están en vuelo.
  Basta con un conjunto o un arreglo de booleanos para cada cosa.
- Estructura el ciclo así: envía peticiones hasta llenar la ventana (si no
  estás en choke), lee un mensaje, actualiza el estado y repite hasta tener
  todos los bloques.
- Usa el tamaño de pieza de tu torrent para saber la longitud del último
  bloque; nunca pidas más allá del final de la pieza.
- Verifica con [SHA-1](ref:sha1 "SHA-1 en la biblioteca estándar") sobre los
  bytes ensamblados, no sobre una conversión a texto.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
i=0
while [ $i -lt 12000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi132000e4:name9:lines.txt12:piece lengthi131072e6:pieces40:<\353\014\374\303/\343\036+X\347\234\232=\237{j\311\232\350\356\324o\311\237#43\214\037\301a\213\320\300\220\212II$e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > t.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-XX0100-example00000"
  send 00000002 05 c0
  expect 00000001 02
  send 00000001 01
  # five requests in flight
  expect 0000000d 06 00000000 00000000 00004000  0000000d 06 00000000 00004000 00004000  0000000d 06 00000000 00008000 00004000  0000000d 06 00000000 0000c000 00004000  0000000d 06 00000000 00010000 00004000
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000000 00014000 00004000   # block 0 arrived: request block 5
  send 00004009 07 00000000 00004000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00018000 00004000
  send 00004009 07 00000000 00008000
  send-file data.bin 32768 16384
  expect 0000000d 06 00000000 0001c000 00004000
  send 00004009 07 00000000 0000c000
  send-file data.bin 49152 16384
  send 00004009 07 00000000 00010000
  send-file data.bin 65536 16384
  send 00004009 07 00000000 00014000
  send-file data.bin 81920 16384
  send 00004009 07 00000000 00018000
  send-file data.bin 98304 16384
  send 00004009 07 00000000 0001c000
  send-file data.bin 114688 16384
EOF
swarm start swarm.txt
bt piece t.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
dd if=data.bin of=want0.bin bs=131072 count=1 2>/dev/null
swarm cmp want0.bin piece0.bin
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- `line N: no data for 10 seconds (expected ... 00014000 ...)`: no rellenaste
  la ventana después de un bloque, o esperaste primero las cinco respuestas.
- `expected ... 00008000 ... received ... 00014000 ...`: pides los bloques en
  orden de llegada en lugar del bloque faltante más bajo.
- Después de un `choke` las peticiones no coinciden: conservaste como
  pendientes las peticiones descartadas o saltaste bloques que nunca llegaron.
- `first difference at byte 16384`: los bloques se escriben en el
  desplazamiento equivocado.
- Se acepta la pieza corrupta: comparas el hash con los 20 bytes de otra pieza
  o comparas hexadecimal con bytes.

## Criterios de aceptación

- Se mantienen cinco peticiones en vuelo y la ventana se rellena después de
  cada bloque.
- El último bloque de la última pieza pide solo los bytes restantes.
- Los bloques que llegan desordenados se colocan según su desplazamiento.
- Después de un `choke`, los bloques faltantes se vuelven a pedir desde el más
  bajo.
- Se ignoran los bloques que no se pidieron.
- Una pieza cuyo SHA-1 no coincide hace fallar el comando y no se crea
  `SALIDA`.
- Un bloque de longitud distinta a la pedida hace fallar el comando.
