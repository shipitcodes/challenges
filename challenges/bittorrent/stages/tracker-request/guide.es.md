## Preguntarle al tracker

`bt info` ya conoce la URL del tracker (`announce`), la longitud del archivo y
el info hash. Para encontrar pares, un cliente se **anuncia** ante ese tracker
con una petición HTTP GET y recibe un diccionario bencode. En esta etapa
agregas `bt peers ARCHIVO.torrent`, que envía el anuncio y lee la respuesta.
Las pruebas levantan un servidor HTTP real en tu máquina, así que este es tu
primer código de red.

```mermaid
---
title: Anuncio
---
sequenceDiagram
  participant bt as bt peers
  participant tr as tracker (127.0.0.1)
  bt->>tr: GET /announce?info_hash=...&peer_id=...&left=...
  tr-->>bt: 200 OK, cuerpo d8:intervali1800e5:peers0:e
  Note over bt: imprime interval y peers
```

## La petición de anuncio

Arma la URL a partir de `announce`: agrega `?` (o `&` si `announce` ya contiene
un `?`) y estos siete parámetros, que define
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Peticiones y respuestas del tracker"):

| Parámetro    | Valor en este proyecto                                |
| ------------ | ----------------------------------------------------- |
| `info_hash`  | los 20 bytes del info hash, codificados en porcentaje |
| `peer_id`    | `-SC0001-shipcode0001` (siempre estos 20 bytes)       |
| `port`       | `6881`                                                |
| `uploaded`   | `0`                                                   |
| `downloaded` | `0`                                                   |
| `left`       | el `length` del torrent                               |
| `compact`    | `1`                                                   |

El tracker lee los parámetros por nombre, así que su orden no importa; no
envíes otros. El peer id es fijo para que las pruebas sean reproducibles (los
clientes reales generan uno por sesión, consulta
[BEP 20](https://www.bittorrent.org/beps/bep_0020.html "Convenciones del peer id")).
Tu cliente no acepta conexiones entrantes; `6881` es solo el valor
convencional.

### Codificar bytes en porcentaje

`info_hash` es binario: sus 20 bytes pueden ser cualquier cosa, incluidos `&`,
`=`, `%`, el espacio o 0xFF. Codifica **cada byte** como `%` y dos dígitos
hexadecimales, salvo los caracteres no reservados `A-Z a-z 0-9 - . _ ~`, que
pueden quedarse tal cual
([RFC 3986](https://www.rfc-editor.org/rfc/rfc3986#section-2.1 "Codificación en porcentaje en las URI")).
Nunca escribas `+` en lugar de un espacio: el tracker de prueba, como muchos
reales, lee `+` como un signo de más. Trabaja directamente sobre los bytes;
codificar una conversión a texto del hash cambia los bytes mayores que 0x7F.

## La respuesta

Acepta solo el estado 200. El cuerpo debe ser un diccionario bencode:

- Si tiene `failure reason`, el tracker rechazó el anuncio: falla con un
  mensaje de error que incluya ese texto.
- Si no, `interval` (un entero) y `peers` (una cadena de bytes) son
  obligatorios. Ignora otras claves como `complete` o `min interval`.

Imprime:

```text
interval: <interval>
peers: <número de pares>
```

En esta etapa las pruebas siempre responden con una lista vacía (`5:peers0:`),
así que la segunda línea es `peers: 0`. La siguiente etapa decodifica la
lista. Falla con `error:` y código 1 si no puedes contactar al tracker, si
responde otro estado, si envía bencode inválido o si le falta `interval` o
`peers`.

## El enjambre de prueba

A partir de ahora los escenarios usan `swarm`, una red falsa que proporciona el
arnés. Un guion describe cada escucha; `swarm start` abre cada escucha en
`127.0.0.1` con un puerto efímero y espera a que estén listas; `swarm port
NOMBRE` imprime un puerto; `swarm stop` detiene todo e imprime un informe. Una
escucha `http` responde cada petición con su siguiente `reply ESTADO BYTES...`
(hexadecimal, `"texto"` o ambos) y registra la petición: el informe imprime su
método y su ruta, y luego cada parámetro de la consulta **decodificado y vuelto
a codificar de forma canónica** (`%XX` en mayúsculas salvo los caracteres no
reservados), ordenados por nombre. Así, distintas codificaciones válidas de los
mismos bytes producen el mismo informe. El README de tu starter documenta el
formato completo del guion.

Como el puerto cambia en cada ejecución, el escenario arma el torrent después
de arrancar el enjambre: `${#url}` es la longitud en bytes de la URL, justo lo
que bencode necesita antes de los dos puntos.

## Ejemplo

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali1800e5:peers0:e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
```

stdout (las dos líneas de tu cliente y después el informe de `swarm stop`):

```text
interval: 1800
peers: 0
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

- Reutiliza tu decodificador y tu código de `info` para el torrent, el info
  hash y `length`, y también para el cuerpo que envía el tracker.
- Codifica en porcentaje con un ciclo corto sobre los bytes; no pases el info
  hash por una función de codificación de URL que espera texto.
- Usa el cliente HTTP estándar ([HTTP GET](ref:http-get "Enviar una petición HTTP GET")),
  con un límite de unos cuantos segundos. Asegúrate de que no se use un proxy
  para `127.0.0.1`.
- Lee todo el cuerpo como bytes antes de decodificarlo.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali1800e5:peers0:e"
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

- `info_hash=%2B...` donde se esperaba `%20`: codificaste un espacio como `+`.
- Bytes de más o incorrectos como `%C3%BF` en `info_hash`: el hash pasó por una
  cadena de texto.
- `http tracker: no request`: tu cliente falló antes de enviar algo; revisa su
  stderr.
- Falta un parámetro o tiene otro valor: compara la lista ordenada del informe
  con la tabla de arriba.
- La petición llega al tracker pero no imprimes nada: revisa el código de
  estado y que decodifiques el cuerpo como bytes bencode.

## Criterios de aceptación

- El anuncio lleva los siete parámetros con los valores esperados.
- Los bytes binarios del info hash se codifican en porcentaje correctamente.
- Los parámetros se agregan con `&` a una URL de anuncio que ya tiene consulta.
- Se ignoran las claves desconocidas de la respuesta.
- Un `failure reason` hace fallar el comando y aparece en el mensaje de error.
- Un estado distinto de 200 hace fallar el comando.
- Un bencode inválido o la falta de `interval` hacen fallar el comando.
