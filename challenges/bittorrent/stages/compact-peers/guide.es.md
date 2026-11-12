## Leer la lista de pares

`bt peers` ya se anuncia e imprime `interval`. Como pide `compact=1`, el
tracker devuelve `peers` como una sola cadena binaria donde cada par ocupa
**6 bytes**: 4 para la dirección IPv4 y 2 para el puerto TCP, en orden de red
(big-endian), como especifica
[BEP 23](https://www.bittorrent.org/beps/bep_0023.html "Listas compactas de pares").
Ahora decodificas esa lista.

| 6 bytes (hex)   | Dirección             |
| --------------- | --------------------- |
| `7f000001 1ae1` | `127.0.0.1:6881`      |
| `c0a8c801 c8d5` | `192.168.200.1:51413` |

El puerto es `primer byte × 256 + segundo byte`: 0x1A × 256 + 0xE1 = 6881.

## Contrato

`bt peers ARCHIVO.torrent` imprime, después de las dos líneas de la etapa
anterior, una línea por par con la forma `a.b.c.d:puerto` en decimal:

```text
interval: <interval>
peers: <número de pares distintos>
<ip>:<puerto>
...
```

- Conserva el orden del tracker y elimina las entradas repetidas (misma
  dirección y puerto), quedándote con la primera. `peers:` cuenta los pares que
  imprimes.
- Falla con `error:` y código 1 si la longitud de `peers` no es múltiplo de 6
  o si `peers` no es una cadena de bytes (algunos trackers envían en su lugar
  una lista de diccionarios; este proyecto solo admite la forma compacta).
- Una cadena vacía es una lista vacía válida, como en la etapa anterior.

## Ejemplo

`c0a8c801c8d5` es 192.168.200.1:51413 y la tercera entrada repite la primera:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers18:" 7f0000011ae1 c0a8c801c8d5 7f0000011ae1 "e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
```

stdout:

```text
interval: 900
peers: 2
127.0.0.1:6881
192.168.200.1:51413
http tracker: GET /announce
  compact=1
  downloaded=0
  info_hash=%7B%5E%91%8F6I%08%AF%AB%93~%CD%D8%40Y%DF%B6%11%02%B7
  left=12
  peer_id=-SC0001-shipcode0001
  port=6881
  uploaded=0
```

## Cómo implementarlo

- Recorre la cadena de 6 en 6 bytes. Cada octeto es un byte sin signo; el
  puerto es un valor de 16 bits big-endian ([enteros big-endian](ref:big-endian "Leer enteros big-endian a partir de bytes")).
- Trata la cadena como bytes aunque parezca texto: un par puede ser
  `101.58.49.58`, cuyos bytes son `e:1:`.
- Usa un conjunto de cadenas como `ip:puerto` para descartar repetidos
  mientras guardas una lista para el orden.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers18:" 7f0000011ae1 c0a8c801c8d5 7f0000011ae1 "e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- Octetos o puertos negativos como `192.-88.-56.1` o `-14123`: los bytes con
  signo (Java) se ampliaron sin máscara.
- Puerto 57626 en lugar de 6881: leíste el puerto en orden little-endian.
- Los pares salen en otro orden: los ordenaste o usaste un conjunto sin orden
  para imprimir.
- La decodificación falla con pares cuyos bytes contienen `e` o `:`: no leíste
  `peers` como una cadena con prefijo de longitud.

## Criterios de aceptación

- Dos pares compactos se imprimen como `ip:puerto`.
- Los bytes mayores que 127 en direcciones y puertos son sin signo.
- Los pares repetidos se eliminan conservando la primera copia y el orden.
- Una cadena de pares cuyos bytes parecen bencode se decodifica bien.
- Muchos pares conservan el orden del tracker.
- Se rechaza una longitud que no es múltiplo de 6.
- Se rechaza una lista de pares no compacta (de diccionarios).
