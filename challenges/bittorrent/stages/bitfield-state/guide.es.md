## Quién tiene qué, y cuándo puedes pedir

`bt piece` ya separa mensajes y descarga una pieza de un bloque. Dos partes del
estado de la conexión deciden **si** puedes pedirla:

- **Choke.** Toda conexión empieza en _choke_: el par no va a responder
  peticiones. `unchoke` te permite pedir; `choke` lo retira y descarta toda
  petición que el par todavía no haya respondido.
- **Disponibilidad.** `bitfield` dice qué piezas tiene el par; `have` agrega
  una pieza. Solo pides piezas que el par anunció.

En esta etapa `bt piece` respeta ambas reglas y rechaza los anuncios de
disponibilidad inválidos.

## El bitfield

El contenido tiene un bit por pieza, empezando por el más significativo: el bit
0x80 del primer byte es la pieza 0, 0x40 es la pieza 1, y así sucesivamente; el
segundo byte empieza en la pieza 8. Con 3 piezas, `e0` (1110 0000) significa
"piezas 0, 1 y 2" y `80` significa "solo la pieza 0". El contenido debe medir
exactamente ⌈piezas / 8⌉ bytes y los bits sin usar del final (los _bits
sobrantes_) deben estar en 0. Un par que no tiene nada puede omitir el bitfield
y enviar solo mensajes `have`, o nada.

## Contrato

`bt piece` conserva todo lo de la etapa anterior y además:

1. La disponibilidad empieza vacía. `bitfield` marca sus piezas; `have N` marca
   la pieza `N`. Falla con `error:` si un bitfield tiene una longitud
   incorrecta o activa un bit sobrante, o si un `have` nombra una pieza que no
   existe.
2. Nunca envíes `request` en choke. Cuando llegue `unchoke`, decide: si el par
   anunció la pieza, pídela; si no, falla con `error:` sin enviar ninguna
   petición y no crees `SALIDA`.
3. Si llega `choke` mientras tu petición está pendiente, la petición se
   descarta: no esperes respuesta, espera el siguiente `unchoke` y envía la
   misma petición otra vez.

| Evento                         | ¿En choke? | Qué hace tu cliente                     |
| ------------------------------ | ---------- | --------------------------------------- |
| conexión abierta               | sí         | envía el handshake y luego `interested` |
| `bitfield` / `have`            | sin cambio | actualiza la disponibilidad             |
| `unchoke`                      | no         | pide la pieza (o falla si no la tiene)  |
| `choke` con petición pendiente | sí         | olvida la petición y espera             |
| `unchoke` otra vez             | no         | vuelve a enviar la petición             |

```mermaid
---
title: Estado de choke de una conexión
---
stateDiagram-v2
  [*] --> Choke
  Choke --> SinChoke: unchoke
  SinChoke --> Choke: choke (se descartan las peticiones pendientes)
  SinChoke --> SinChoke: pedir y recibir bloques
```

Los pares con guion usan `quiet MS`: el par espera ese tiempo y reporta un
fallo si tu cliente envía algo mientras tanto. Así comprueban las pruebas que
no pides en choke.

## Ejemplo

El par anuncia la pieza 0 solo con `have`, hace unchoke, vuelve a hacer choke
justo después de tu petición y hace unchoke otra vez:

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000005 04 00000000   # have 0 (no bitfield)
  expect 00000001 02     # interested
  quiet 300                   # no request while choked
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000001 00       # choke: the request is dropped
  quiet 300
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # the same request again
  send 00000015 07 00000000 00000000
  send-file hello.txt 0 12
EOF
swarm start swarm.txt
bt piece hello.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
swarm cmp hello.txt piece0.bin
```

stdout:

```text
piece 0: 12 bytes
tcp a: script complete
piece0.bin: identical (12 bytes)
```

## Cómo implementarlo

- Guarda estado por conexión: un booleano `choked` (al inicio verdadero) y un
  booleano por pieza.
- Procesa los mensajes de estado en un solo lugar que puedas llamar tanto al
  esperar `unchoke` como al esperar bloques.
- Calcula la longitud esperada del bitfield a partir del número de piezas y
  revisa los bits sobrantes con una máscara sobre el último byte.
- Toma el momento en que llega `unchoke` como punto de decisión; los `have`
  posteriores no cambian esa decisión.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000005 04 00000000   # have 0 (no bitfield)
  expect 00000001 02     # interested
  quiet 300                   # no request while choked
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000001 00       # choke: the request is dropped
  quiet 300
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # the same request again
  send 00000015 07 00000000 00000000
  send-file hello.txt 0 12
EOF
swarm start swarm.txt
bt piece hello.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
swarm cmp hello.txt piece0.bin
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- `expected silence, received 0000000d 06...`: enviaste una petición en choke.
- `line N: no data for 10 seconds` después de un `choke`: no volviste a enviar
  la petición después del `unchoke`.
- Una petición de una pieza que el par no tiene aparece como `extra bytes
after the script`: revisa la disponibilidad en el `unchoke`.
- Se rechaza una pieza válida anunciada solo con `have`: la disponibilidad
  también viene de `have`, no solo del bitfield.
- Orden de bits invertido (la pieza 0 leída del bit 0x01): la primera pieza es
  el bit más significativo.

## Criterios de aceptación

- No se envía ninguna petición en choke.
- Después de `choke` y `unchoke` se vuelve a enviar la petición pendiente.
- Un mensaje `have` agrega una pieza al bitfield.
- Funciona un par que solo envía mensajes `have`.
- Una pieza que el par no tiene falla sin peticiones y sin `SALIDA`.
- Se rechaza un bitfield con bits sobrantes activos.
- Se rechaza un bitfield de tamaño incorrecto.
- Se rechaza un `have` de una pieza que no existe.
