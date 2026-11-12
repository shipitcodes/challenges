## El cliente completo, de principio a fin

Ya tienes todas las partes: el torrent, el anuncio, la lista de pares, el
handshake y las piezas verificadas. En esta etapa las unes en el comando que un
usuario realmente quiere, `bt download ARCHIVO.torrent SALIDA`: pedirle pares
al tracker, descargar todas las piezas por una conexión, revisar el SHA-1 de
cada una y escribir el archivo reconstruido.

```mermaid
---
title: bt download con un par
---
flowchart LR
  torrent[leer el torrent] --> announce[anunciarse al tracker]
  announce --> connect[handshake, interested, unchoke]
  connect --> pieces[piezas 0, 1, 2, ... una a la vez]
  pieces --> verify[SHA-1 de cada pieza]
  verify --> write[escribir SALIDA con exactamente length bytes]
```

## Contrato

`bt download ARCHIVO.torrent SALIDA`:

1. Lee el torrent y se anuncia exactamente una vez, como `bt peers` (mismos
   parámetros, mismo manejo de la respuesta). Si la lista de pares está vacía,
   falla.
2. Se conecta al par, intercambia handshakes, envía `interested` y espera
   `unchoke`, con las reglas de las etapas anteriores (disponibilidad, límite de
   5 segundos, manejo de choke).
3. Descarga las piezas en orden de índice, **una pieza a la vez** en esa
   conexión: termina y verifica una pieza antes de pedir el primer bloque de la
   siguiente. Dentro de una pieza, los bloques van en pipelining exactamente
   como en `bt piece`.
4. Cuando todas las piezas están verificadas, escribe `SALIDA` con exactamente
   `length` bytes, reemplazando cualquier archivo existente, cierra la conexión
   e imprime:

```text
downloaded <length> bytes (pieces: <número de piezas>)
```

Si algo falla (el tracker no responde o rechaza el anuncio, no hay pares, el par
se desconecta, una pieza no pasa la verificación y ningún otro par puede
darla), escribe `error: ...` en stderr, termina con código 1 y no crees
`SALIDA`. Guarda las piezas en memoria o en un archivo temporal hasta el final;
los archivos de las pruebas son pequeños.

En esta etapa cada prueba incluye un solo par que tiene todas las piezas. La
siguiente etapa agrega varios pares y la última, los reintentos. Las reglas que
implementas ahora (orden de índice, una pieza a la vez por conexión) son la
base de ambas.

## Ejemplo

33000 bytes de texto en tres piezas: 16384, 16384 y 232 bytes, cada una de un
solo bloque. El tracker devuelve el puerto del par `a` con `{port:a}`:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers6:" 7f000001 {port:a} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
```

stdout:

```text
downloaded 33000 bytes (pieces: 3)
http tracker: GET /announce
  compact=1
  downloaded=0
  info_hash=%05%96u%B8%9D%40%86%B1%D4%81%10%FFV%8F%97I%F4%0Bf%AB
  left=33000
  peer_id=-SC0001-shipcode0001
  port=6881
  uploaded=0
tcp a: script complete
out.bin: identical (33000 bytes)
```

## Cómo implementarlo

- Reorganiza lo que tienes en partes reutilizables: "anunciarse y obtener
  pares", "conectarse y esperar unchoke", "descargar y verificar la pieza N en
  esta conexión". `bt peers`, `bt handshake` y `bt piece` deben seguir
  funcionando.
- Escribe el resultado de una vez al final, con exactamente `length` bytes.
  Abrir `SALIDA` para escritura debe truncar un archivo existente más largo.
- Cierra todas las conexiones antes de salir: los pares con guion esperan a que
  cierres para reportar `script complete`.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers6:" 7f000001 {port:a} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- `out.bin: 49152 bytes, expected 32769`: escribiste piezas completas más allá
  del final o no truncaste un archivo existente.
- `out.bin: first difference at byte 16384`: la pieza 1 quedó en el
  desplazamiento equivocado o con los datos de otra pieza.
- `expected ... 00000001 ..., received ... 00000002 ...`: te saltaste una pieza
  o empezaste la siguiente antes de terminar la anterior.
- `tcp a: extra bytes after the script`: pediste algo que el plan no incluía,
  como una pieza dos veces.
- `out.bin` existe después de un fallo: escribe el archivo solo cuando todo esté
  verificado.

## Criterios de aceptación

- Se descargan todas las piezas de un par y el archivo es idéntico.
- Se descargan piezas de varios bloques.
- Una última pieza de un byte produce un archivo de la longitud exacta.
- Se descarga un archivo menor que un bloque.
- Un archivo de salida existente más grande se reemplaza por el archivo exacto.
- Si el tracker no da pares, el comando falla sin `SALIDA`.
- Si el único par envía una pieza corrupta, el comando falla sin `SALIDA`.
- Un tracker que no responde hace fallar el comando, mientras que uno
  disponible funciona.
