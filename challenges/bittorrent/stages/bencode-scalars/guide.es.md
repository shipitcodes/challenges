## Un cliente BitTorrent empieza por los bytes

En doce etapas vas a construir `bt`, un cliente BitTorrent que lee un archivo
`.torrent`, le pide pares a un tracker, habla con esos pares por TCP y descarga
un archivo que verifica pieza por pieza. Todo lo que BitTorrent guarda o
intercambia como metadatos —el archivo `.torrent` y las respuestas del
tracker— usa un único formato de serialización: **bencode**. Empiezas
decodificando sus dos tipos escalares: enteros y cadenas de bytes.

## Cómo se ejecuta tu programa

Este primer contrato se mantiene durante todo el proyecto:

- Cada prueba es un **escenario**: un pequeño script POSIX `sh`. El arnés
  (`harness/run.sh`, ya incluido en tu starter) lo ejecuta con `sh -e` en un
  directorio temporal vacío, con tu programa en el `PATH` como `bt`,
  `LC_ALL=C`, `TZ=UTC` y un `HOME` temporal. No modifiques el arnés.
- La prueba compara byte a byte la **salida estándar completa** del escenario
  y su código de salida; las pruebas de error también comprueban que stderr
  contenga `error:`.
- **Errores:** cuando un comando falla, escribe en stderr un mensaje que
  empiece con `error:`, **no escribas nada** en stdout y termina con código 1.
  Los escenarios registran el fallo con `bt ... || echo "exit=$?"`, así que un
  cliente correcto solo imprime `exit=1` en stdout para esa línea.
- Usa solo la biblioteca estándar de tu lenguaje. No se permiten bibliotecas de
  bencode: el decodificador es justo lo que construyes.
- Tu starter compila, pero cada comando responde
  `error: implementa el comando ...` con código 1, así que las pruebas de esta
  etapa fallan hasta que implementes `bt decode`. Es lo esperado.
- `shipcode test` ejecuta en la nube la etapa actual y todas las anteriores;
  `shipcode submit` registra la etapa cuando pasa. Tu README tiene el comando
  de compilación exacto de tu lenguaje.

## El comando `bt decode`

`bt decode` lee **toda la entrada estándar como bytes**, decodifica exactamente
un valor bencode e imprime su representación seguida de un salto de línea. En
esta etapa el valor es un entero o una cadena de bytes; las listas y los
diccionarios llegan en la siguiente.

| Codificación    | Significado                              | `bt decode` imprime |
| --------------- | ---------------------------------------- | ------------------- |
| `i42e`          | entero 42                                | `42`                |
| `i-42e`         | entero −42                               | `-42`               |
| `4:spam`        | cadena de 4 bytes                        | `"spam"`            |
| `0:`            | cadena vacía                             | `""`                |
| `5:caf\303\251` | 5 bytes: `c a f` y los dos bytes de la é | `"caf\xc3\xa9"`     |

Un **entero** es `i`, un `-` opcional, dígitos decimales y `e`. Una **cadena de
bytes** es su longitud en decimal, dos puntos y exactamente esa cantidad de
bytes. La longitud cuenta bytes, nunca caracteres: `é` ocupa dos bytes en
[UTF-8](https://www.rfc-editor.org/rfc/rfc3629 "UTF-8 codifica cada carácter con 1 a 4 bytes"),
así que `café` es `5:`. Bencode está definido en
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "La especificación original de BitTorrent, incluido bencode").

## Solo la forma canónica

Tu decodificador es estricto: cada valor tiene exactamente una codificación
válida. Eso es lo que hace que el info hash de las etapas siguientes esté bien
definido, porque se calcula sobre los bytes exactos del archivo. Rechaza (con
`error:` y código 1):

- enteros sin dígitos (`ie`, `i-e`), sin la `e` final (`i42`) o con algo
  distinto de dígitos después del signo opcional (`i1.5e`);
- ceros a la izquierda (`i03e`, `i00e`) y el cero negativo (`i-0e`); `i0e` es
  válido;
- enteros fuera del rango de 64 bits con signo, de −9223372036854775808 a
  9223372036854775807 inclusive;
- longitudes de cadena con cero a la izquierda (`04:spam`; `0:` es válida),
  longitudes sin `:` después (`4spam`) y cadenas a las que les quedan menos
  bytes que su longitud (`5:spam`, `3:`);
- una entrada vacía, bytes sobrantes después del valor (`i1ei2e`, `4:spamx`) y
  cualquier primer byte que no inicie un valor (`x`).

## Formato de salida

- Un entero se imprime en decimal, con `-` si es negativo.
- Una cadena de bytes se imprime entre comillas dobles. Cada byte de 0x20 a
  0x7E se escribe como su carácter ASCII, salvo `"` → `\"` y `\` → `\\`. Todo
  otro byte se escribe como `\x` seguido de dos dígitos hexadecimales **en
  minúscula**. Un salto de línea se vuelve `\x0a` y el byte 0xFF, `\xff`.

Esta representación no es ambigua a propósito: puedes saber exactamente qué
bytes contiene una cadena aunque no sean texto. El campo `pieces` de un
`.torrent` es binario, así que pronto lo vas a necesitar.

## Ejemplo

El escenario escribe bytes con `printf` (los escapes octales como `\303`
escriben un solo byte) y los pasa a tu cliente por una tubería:

```sh
printf 'i-42e' | bt decode
printf '4:spam' | bt decode
printf '5:caf\303\251' | bt decode
printf '6:\000\377"\\ok' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
```

stdout:

```text
-42
"spam"
"caf\xc3\xa9"
"\x00\xff\"\\ok"
exit=1
```

La última línea falla a propósito: `i03e` no es canónico. Tu cliente escribe
su `error: ...` en stderr y el escenario imprime `exit=1`.

## Bytes, no caracteres

Es la trampa más común de todo el proyecto. Si lees stdin como texto, tu
lenguaje lo decodifica como UTF-8 (o lo rechaza) y las longitudes dejan de
coincidir: `5:caf\303\251` tiene cinco bytes pero cuatro caracteres. Lee bytes
desde el principio ([leer stdin como bytes](ref:read-stdin-bytes "Leer toda la entrada estándar en un arreglo de bytes"))
y mantenlos como bytes hasta imprimir. En Java, `byte` tiene signo: 0xFF se lee
como −1, así que conviértelo con
[`Byte.toUnsignedInt`](ref:byte-type "Cómo representa un byte cada lenguaje")
antes de comparar o formatear.

## Cómo implementarlo

- Guarda la entrada en un solo arreglo de bytes y una posición. Escribe una
  función que decodifique el valor que empieza en una posición y devuelva el
  valor y la posición justo después; la siguiente etapa la reutiliza de forma
  recursiva.
- Para un entero, busca la `e`, revisa tú mismo los caracteres (`-` opcional,
  luego dígitos, forma canónica) y solo después conviértelo. No dejes que un
  parser de biblioteca decida qué es válido: muchos aceptan `+5`, espacios o
  ceros a la izquierda. Usa una conversión de 64 bits que detecte el
  desbordamiento ([conversión a 64 bits](ref:parse-int64 "Convertir texto decimal en un entero de 64 bits")).
- Para una cadena, lee los dígitos hasta `:`, revisa que la longitud sea
  canónica y comprueba que queden bytes suficientes antes de recortar.
- Después de decodificar, la posición debe ser igual a la longitud de la
  entrada.
- Separa el formateador del decodificador y arma toda la salida antes de
  escribirla, para que un error deje stdout vacío.

## Prueba localmente

Compila con el comando `build` de `shipcode.yml` (consulta tu README), guarda
el escenario en un archivo y ejecútalo con el arnés:

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
printf 'i-42e' | bt decode
printf '4:spam' | bt decode
printf '5:caf\303\251' | bt decode
printf '6:\000\377"\\ok' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- `"café"` o un error de longitud con entrada UTF-8: estás leyendo texto en
  lugar de bytes.
- `\x-3d` o dígitos hexadecimales incorrectos: llegó un byte con signo al
  formateador (Java).
- Hexadecimal en mayúsculas (`\xFF`): el formato exige minúsculas.
- Líneas de más antes de `exit=1`: imprimiste parte del resultado antes de
  detectar el error.
- Un caso de error termina con 0: tu parser de enteros aceptó `+`, espacios o
  ceros a la izquierda, o dejaste de leer antes del final de la entrada.

## Criterios de aceptación

- `i42e` imprime `42`.
- `i-42e` e `i0e` imprimen `-42` y `0`.
- Los límites de 64 bits con signo se decodifican exactamente.
- Se rechazan los enteros justo fuera de 64 bits, y se acepta el mínimo.
- Se rechazan `i03e`, `i-0e` e `i00e`; se acepta `i0e`.
- Se rechazan los enteros sin dígitos o sin `e`.
- Las cadenas ASCII, incluida la vacía, se imprimen entre comillas.
- La longitud de una cadena UTF-8 cuenta bytes.
- Los bytes binarios, las comillas y las barras se imprimen con escapes.
- Se rechazan las cadenas más cortas que su longitud o sin dos puntos.
- Se rechaza una longitud con cero a la izquierda.
- Se rechazan los bytes sobrantes, la entrada vacía y un primer byte
  desconocido.
