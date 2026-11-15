## De los escalares a las estructuras

Ya decodificas enteros y cadenas de bytes y los imprimes sin ambigüedad. Un
archivo `.torrent` es un **diccionario** que contiene cadenas, enteros, listas
y otros diccionarios. En esta etapa `bt decode` maneja los dos tipos de
contenedor, anidados a cualquier profundidad, con la misma exigencia que antes.

## Contenedores en bencode

- **Lista:** `l`, cero o más valores, `e`. `l4:spami42ee` es `["spam", 42]`.
- **Diccionario:** `d`, cero o más pares clave/valor, `e`. Cada clave es una
  cadena de bytes. `d3:cow3:moo4:spaml1:a1:bee` es
  `{"cow": "moo", "spam": ["a", "b"]}`.

[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "La especificación original de BitTorrent, incluido bencode")
exige que las claves de un diccionario aparezcan **ordenadas como cadenas de
bytes**. Tu decodificador lo hace cumplir: cada clave debe ser estrictamente
mayor que la anterior, lo que también prohíbe claves repetidas. Compara las
claves byte a byte como valores sin signo (de 0x00 a 0xFF); cuando una clave es
prefijo de la otra, la más corta va primero. Así, `Z` (0x5A) va antes que `a`
(0x61), `a` va antes que `ab` y una clave `\xff` va después de `a`.

```mermaid
---
title: Un valor se decodifica según su primer byte
---
flowchart LR
  start[primer byte] -->|i| int[entero hasta e]
  start -->|0-9| str[longitud, dos puntos, bytes]
  start -->|l| list[valores hasta e]
  start -->|d| dict[pares clave y valor ordenados hasta e]
  list -->|cada elemento| start
  dict -->|cada valor| start
```

## Contrato

Todo lo de la etapa anterior sigue vigente. Además:

- Las listas y los diccionarios pueden anidarse a la profundidad que vas a
  encontrar en un `.torrent`.
- Rechaza una clave que no sea cadena de bytes (`di1ei2ee`, `dlei1ee`), claves
  fuera de orden (`d1:bi1e1:ai2ee`, `d2:abi1e1:ai2ee`, `d1:\377i1e1:ai2ee`),
  una clave repetida (`d1:ai1e1:ai2ee`), una clave sin valor (`d1:ae`) y los
  contenedores que terminan antes de su `e` (`l4:spam`, `li1e`, `d1:ai1e`).
- La entrada sigue siendo exactamente un valor: se rechazan `lee` y `dei0e`.

En estos ejemplos `\377` es un solo byte 0xFF, escrito en la notación octal de
`printf`.

Formato de salida:

- Una lista se imprime como `[` + sus elementos separados por `, ` (coma y
  espacio) + `]`; una lista vacía imprime `[]`.
- Un diccionario se imprime como `{` + sus pares separados por `, ` + `}`, cada
  par como `clave: valor` con la clave impresa como cualquier cadena; un
  diccionario vacío imprime `{}`. Los pares conservan el orden del archivo, que
  es el orden de las claves.
- Los escalares se imprimen como en la etapa anterior. Todo queda en una línea.

## Ejemplo

```sh
printf 'l4:spami42ee' | bt decode
printf 'd3:cow3:moo4:spaml1:a1:bee' | bt decode
printf 'd1:Zi1e1:ai2ee' | bt decode
printf 'd1:bi1e1:ai2ee' | bt decode || echo "exit=$?"
```

stdout:

```text
["spam", 42]
{"cow": "moo", "spam": ["a", "b"]}
{"Z": 1, "a": 2}
exit=1
```

Las pruebas también decodifican un archivo `.torrent` completo, como el que vas
a leer en la siguiente etapa: un diccionario cuyo diccionario `info` contiene
una cadena binaria `pieces` de 20 bytes, impresa con escapes `\x`.

## Cómo implementarlo

- Amplía tu función "decodificar el valor en esta posición": después de `l` o
  `d`, repite hasta encontrar `e` y decodifica cada elemento con la misma
  función.
- En los diccionarios, revisa que el siguiente byte inicie una cadena antes de
  decodificar una clave y compara cada clave con la anterior usando una
  comparación lexicográfica sin signo ([comparación de bytes](ref:compare-bytes "Comparar dos secuencias de bytes como valores sin signo")).
- Representa el diccionario de una forma que conserve el orden y admita claves
  que son bytes (una lista de pares funciona en todos los lenguajes). En
  Python los `bytes` ya se comparan correctamente; en Java los `byte[]` no.
- Una `e` faltante aparece como llegar al final de la entrada dentro del ciclo.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
printf 'l4:spami42ee' | bt decode
printf 'd3:cow3:moo4:spaml1:a1:bee' | bt decode
printf 'd1:Zi1e1:ai2ee' | bt decode
printf 'd1:bi1e1:ai2ee' | bt decode || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- Se rechaza `d1:Zi1e1:ai2ee`: comparas sin distinguir mayúsculas o como
  texto.
- Se acepta `d1:\377i1e1:ai2ee`: comparas bytes con signo (0xFF como −1).
- Se rechaza `d1:ai1e2:abi2ee`: cuando una clave es prefijo de la otra, la más
  corta va primero.
- El diccionario sale en otro orden: un mapa hash perdió el orden del archivo.
- Hay espacios en otros lugares: el separador es exactamente `, ` entre
  elementos y `: ` entre clave y valor.

## Criterios de aceptación

- `l4:spami42ee` imprime `["spam", 42]`.
- Las listas y los diccionarios vacíos, también anidados, imprimen `[]` y `{}`.
- Un diccionario con una lista dentro se imprime con claves y valores.
- Las listas y los diccionarios anidados se imprimen de forma recursiva.
- Se aceptan claves ordenadas como bytes sin signo, incluidas las que son
  prefijo de otra.
- Se rechazan claves fuera de orden, y se acepta un diccionario ordenado.
- Se rechaza una clave repetida.
- Se rechaza una clave que no es cadena.
- Se rechazan contenedores sin su `e` y claves sin valor.
- Se rechazan los bytes después de un contenedor completo.
- Un archivo `.torrent` completo se decodifica, con su `pieces` binario
  escapado.
