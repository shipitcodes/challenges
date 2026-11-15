## Mensajes después del handshake

Después del handshake, los dos lados intercambian **mensajes** por la misma
conexión TCP. TCP es un flujo de bytes, no una secuencia de paquetes: un
`read` puede devolver medio mensaje, o tres mensajes y el inicio de un cuarto.
Por eso cada mensaje empieza con su propia longitud. En esta etapa agregas
`bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA`, que descarga una pieza que
cabe en un solo bloque (16 KiB o menos) y la escribe en `SALIDA`.

## Formato de los mensajes

```text
<longitud: 4 bytes, big-endian> <id: 1 byte> <contenido: longitud - 1 bytes>
```

Una longitud de 0 (cuatro bytes en cero) es un **keep-alive**: sin id ni
contenido. Estos son los mensajes de
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Protocolo de pares: handshake y mensajes")
que necesitas:

|  id | Nombre     | Contenido                                           | Sentido en esta etapa |
| --: | ---------- | --------------------------------------------------- | --------------------- |
|   0 | choke      | ninguno                                             | par → tú              |
|   1 | unchoke    | ninguno                                             | par → tú              |
|   2 | interested | ninguno                                             | tú → par              |
|   4 | have       | índice de pieza (4 bytes)                           | par → tú              |
|   5 | bitfield   | un bit por pieza                                    | par → tú              |
|   6 | request    | índice, inicio, longitud (4 bytes cada uno)         | tú → par              |
|   7 | piece      | índice, inicio (4 bytes cada uno), bytes del bloque | par → tú              |

Los demás ids (3 not interested, 8 cancel, 9 port, 20 para los mensajes de
extensión de [BEP 10](https://www.bittorrent.org/beps/bep_0010.html "Protocolo de extensiones")
y cualquier id desconocido) se leen completos y se ignoran. Todos los enteros
son big-endian sin signo.

## Contrato

`bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA`:

1. Valida `ÍNDICE`: un entero decimal de 0 al número de piezas − 1. Si no lo
   es, falla **antes de conectarse**.
2. Se conecta e intercambia handshakes como `bt handshake`.
3. Envía `interested` (`00000001 02`) en cuanto recibe un handshake válido, sin
   esperar ningún otro mensaje.
4. Lee mensajes hasta que el par envía `unchoke`. Antes, el par puede enviar
   `bitfield`, `have`, keep-alives o cualquier otra cosa, partida de cualquier
   forma.
5. Envía **un** `request`: índice `ÍNDICE`, inicio 0 y longitud igual al
   tamaño de la pieza (la última puede ser más corta).
6. Lee mensajes hasta que llega el mensaje `piece` de ese índice e inicio,
   escribe su bloque en `SALIDA` e imprime `piece <ÍNDICE>: <tamaño> bytes`.

Tu cliente no envía nada más: ni keep-alives, ni `have`, ni `not interested`.
Falla con `error:` y código 1 si el par cierra o se queda callado 5 segundos
antes de que llegue el bloque; en ese caso no crees `SALIDA`.

El par con guion revisa cada uno de tus mensajes byte a byte, así que el
informe te dice exactamente qué enviaste. Las dos etapas siguientes precisan
las reglas de `choke`, de disponibilidad y de las piezas de varios bloques.

## Ejemplo

Este par tiene la única pieza de 12 bytes de `hello.txt`. Envía un bitfield y
un keep-alive antes de esperar `interested`; `send-file` envía bytes de un
archivo del escenario:

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000002 05 80   # bitfield: piece 0
  send 00000000            # keep-alive
  expect 00000001 02     # interested
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000015 07 00000000 00000000              # piece 0 0 + 12 bytes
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

`swarm cmp` compara dos archivos después de detener el enjambre e imprime
`identical`, el primer byte distinto, los tamaños o `missing`.

## Cómo implementarlo

- Construye una función "leer un mensaje" sobre tu función "leer exactamente
  n bytes": lee 4 bytes, conviértelos en una longitud sin signo
  ([enteros big-endian](ref:big-endian "Leer enteros big-endian a partir de bytes"))
  y luego lee esa cantidad de bytes. Devuelve un keep-alive si la longitud es 0.
- Usa un lector con búfer por conexión: la respuesta al handshake y los
  primeros mensajes suelen llegar en una sola lectura.
- Arma los mensajes que envías de la misma forma: longitud, id, contenido.
- Pon un límite razonable a la longitud que aceptas (ningún mensaje de este
  proyecto supera por mucho los 16 KiB) para que un prefijo corrupto no te haga
  reservar gigabytes.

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
  send 00000002 05 80   # bitfield: piece 0
  send 00000000            # keep-alive
  expect 00000001 02     # interested
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000015 07 00000000 00000000              # piece 0 0 + 12 bytes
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

- `line N: expected 00000001 02, received nothing`: no enviaste `interested`,
  o esperaste antes un bitfield o un unchoke.
- `extra bytes after the script`: enviaste algo que el par no esperaba, como
  un segundo request o un keep-alive.
- Se queda esperando con mensajes partidos: tu lector supone que un `read`
  devuelve un mensaje.
- La longitud pedida para la última pieza es incorrecta: calcula el tamaño a
  partir de `length`, no de `piece length`.
- `piece0.bin: missing`: imprimiste la línea del resultado pero no escribiste
  `SALIDA` (o la escribiste con otro nombre).

## Criterios de aceptación

- Una pieza de un bloque se descarga y se escribe exacta.
- La petición de la última pieza pide solo su tamaño real.
- Se ignoran los keep-alives y los mensajes que no se usan, incluidos los de
  extensión.
- Los mensajes partidos en cualquier byte se reensamblan.
- Se procesan todos los mensajes que llegan juntos.
- Se envía `interested` aunque `unchoke` llegue antes.
- Si el par se va antes del bloque, el comando falla y no se crea `SALIDA`.
- Un índice fuera del torrent falla sin conectarse, mientras que un índice
  válido funciona.
