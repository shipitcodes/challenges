## El archivo `.torrent` y su identidad

Tu decodificador ya maneja cualquier valor bencode. Un archivo `.torrent` es un
diccionario bencode: `announce` guarda la URL del tracker e `info` describe el
archivo y cómo se divide en piezas. En esta etapa agregas
`bt info ARCHIVO.torrent`, que valida esos metadatos y calcula la identidad del
torrent: el **info hash**.

## Modelo mental

Un torrent de un solo archivo se ve así (mostrado con `bt decode`, con los
bytes binarios recortados):

```text
{"announce": "http://tracker.example/announce",
 "info": {"length": 40000, "name": "notes.txt", "piece length": 16384, "pieces": "\xb4Y..."}}
```

- `length`: el tamaño del archivo en bytes.
- `piece length`: el archivo se corta en piezas de esa cantidad de bytes; la
  última pieza se queda con lo que sobra.
- `pieces`: un hash SHA-1 de 20 bytes por pieza, concatenados. Es binario, no
  texto hexadecimal.

Con `length` 40000 y `piece length` 16384 hay tres piezas de 16384, 16384 y
7232 bytes. En general:

$$
\text{piezas} = \left\lceil \frac{\text{length}}{\text{piece length}} \right\rceil
$$

El **info hash** es el SHA-1 del valor `info` codificado en bencode, tal como
sus bytes aparecen en el archivo, desde su `d` hasta la `e` que lo cierra. Los
trackers y los pares usan esos 20 bytes para saber que hablas del mismo
torrent. Cualquier cambio dentro de `info` (incluso una clave que tu cliente
nunca lee, como `private` o `source`) produce otro info hash, y las claves
antes o después de `info` en el archivo no participan. Consulta
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "La especificación original de BitTorrent: archivos de metadatos e info hash")
y [SHA-1](https://www.rfc-editor.org/rfc/rfc3174 "El hash de 160 bits que se usa para el info hash y para cada pieza").

## Contrato

`bt info ARCHIVO.torrent` lee el archivo como bytes, lo decodifica con tu
decodificador estricto e imprime:

```text
announce: <announce>
name: <name>
length: <length>
piece length: <piece length>
info hash: <40 dígitos hexadecimales en minúscula>
pieces: <número de piezas>
  <índice> <tamaño> <SHA-1 de esa pieza, 40 dígitos hexadecimales en minúscula>
```

Hay una línea con sangría por pieza, desde el índice 0, con dos espacios antes
del índice y un espacio entre campos. `announce` y `name` se imprimen como sus
bytes originales, sin escapes, y cada línea termina en salto de línea.

Falla con `error:` y código 1 cuando:

- el archivo no se decodifica o el nivel superior no es un diccionario;
- falta `announce` o no es una cadena, o falta `info` o no es un diccionario;
- `info` contiene `files`: este proyecto no admite torrents de varios archivos;
- `name` no es una cadena, `piece length` o `length` no son enteros mayores que
  0, o `pieces` no es una cadena cuya longitud sea múltiplo de 20;
- el número de hashes no coincide con la fórmula de arriba.

## Ejemplo

El escenario escribe primero el diccionario `info` en `info.bin` y luego lo
envuelve en un torrent. Así ves exactamente qué bytes cubre el info hash: el
SHA-1 del propio `info.bin`.

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
bt info hello.torrent
```

stdout:

```text
announce: http://tracker.example/announce
name: hello.txt
length: 12
piece length: 16384
info hash: 7b5e918f364908afab937ecdd84059dfb61102b7
pieces: 1
  0 12 22596363b3de40b06f981fb85d82312e8c0ed511
```

## Cómo implementarlo

- Haz que tu decodificador recuerde dónde empieza y termina cada valor en la
  entrada, o al menos el valor de la clave `info` del nivel superior. Luego
  calcula el hash de ese fragmento de los bytes originales
  ([SHA-1](ref:sha1 "SHA-1 en la biblioteca estándar")). Volver a codificar el
  diccionario decodificado también funciona con un decodificador estricto,
  pero recortar es más simple y no puede cambiar ningún byte.
- Lee el archivo como bytes ([leer un archivo](ref:read-file-bytes "Leer un archivo completo como bytes")).
- Calcula el tamaño de cada pieza a partir de `length` y `piece length`; solo
  la última puede ser más corta.
- Escribe `announce` y `name` como bytes. En Java, `System.out.print(String)`
  codifica texto; escribe los bytes originales
  ([escribir bytes en stdout](ref:write-stdout-bytes "Escribir bytes sin transformar en la salida estándar")).

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
bt info hello.torrent
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- El info hash solo falla cuando el torrent tiene claves de más: reconstruiste
  `info` con los campos que conoces en lugar de usar sus bytes exactos.
- El info hash falla cuando hay claves después de `info`: tu fragmento no
  termina en la `e` que cierra `info`.
- Hashes incorrectos o un error de decodificación con un `pieces` binario: en
  algún punto el archivo se convirtió en texto.
- `name: caf?.txt` o algo parecido: el nombre se decodificó y se volvió a
  codificar en lugar de escribirse como bytes.
- El tamaño de la última pieza falla cuando la longitud es múltiplo exacto: en
  ese caso la última pieza está completa.

## Criterios de aceptación

- Un torrent de una pieza imprime sus metadatos, su info hash y la línea de la
  pieza.
- La última pieza ocupa el resto del archivo.
- Si la longitud es múltiplo de la longitud de pieza, todas las piezas están
  completas.
- Las claves de `info` que el cliente no usa también cambian el info hash.
- El info hash es exacto aunque haya claves después de `info` en el archivo.
- Los bytes de `pieces` que parecen delimitadores de bencode y un nombre UTF-8
  se tratan como bytes.
- Se rechaza un `pieces` que no es múltiplo de 20 bytes, y se acepta un
  torrent válido.
- Se rechaza un número de hashes que no cuadra con la longitud.
- Se rechaza una longitud de pieza igual a 0.
- Se rechaza un torrent de varios archivos.
- Se rechazan los torrents sin `info` o sin `announce`.
