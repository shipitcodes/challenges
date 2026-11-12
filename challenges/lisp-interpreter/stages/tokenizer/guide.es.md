## Aquí empieza tu intérprete

A lo largo del proyecto construirás un intérprete de un pequeño dialecto de
Lisp. Es un solo programa con una sola interfaz, de la primera etapa a la
última: lee un **programa Lisp completo por la entrada estándar** (texto UTF-8)
y escribe los resultados en la salida estándar. No hay argumentos, archivos ni
sobres JSON: cada prueba envía un programa por stdin y compara stdout, stderr y
el código de salida.

La plantilla de tu lenguaje ya lee stdin, elige el modo y centraliza la salida
de errores. Sus tres funciones de entrada (tokens, ast y evaluación) fallan con
`error: implementa …` y código 1, así que **todas las pruebas fallan a
propósito** hasta que las implementes. Abre el README de la plantilla para ver
el archivo y el comando exactos; por ejemplo, en Python:

```sh
printf ';; mode: tokens\n(list 12 "a b") ; fin\n' | python3 main.py
```

### Tres modos, elegidos por la primera línea

Las primeras etapas construyen el lector, antes de que se pueda evaluar algo.
Para observarlo, el intérprete mira la **primera línea** de la entrada (todo
hasta el primer salto de línea, o la entrada completa si no hay ninguno):

| Primera línea, exacta | Modo       | Etapas |
| --------------------- | ---------- | ------ |
| `;; mode: tokens`     | tokens     | 1      |
| `;; mode: ast`        | ast        | 2 y 3  |
| cualquier otra cosa   | evaluación | 4 a 11 |

La directiva es un comentario normal: sigue siendo la línea 1 del código, así
que el primer token real de una prueba suele estar en la línea 2. Una primera
línea con espacios de más o con `\r` al final no es una directiva.

```mermaid
---
title: Del texto fuente a la salida
---
flowchart LR
  src["texto fuente"] --> tok["tokenizador (etapa 1)"]
  tok --> rd["lector (etapas 2-3)"]
  rd --> ev["evaluador (etapas 4-11)"]
  ev --> out["valores impresos"]
  tok -.->|modo tokens| dump1["volcado de tokens"]
  rd -.->|modo ast| dump2["volcado del árbol"]
```

## Modelo mental: un escáner que nunca retrocede

Un [tokenizador](https://en.wikipedia.org/wiki/Lexical_analysis "Divide el texto en unidades con significado llamadas tokens") recorre el texto una sola vez, de
izquierda a derecha, y agrupa caracteres en tokens. No sabe nada de anidación:
`)(` es una secuencia de tokens perfectamente válida. Revisar que los
paréntesis cierren es trabajo del lector en la etapa 3.

## Reglas de los tokens

| Tipo               | En el código            | Notas                                                  |
| ------------------ | ----------------------- | ------------------------------------------------------ |
| `open`             | `(`                     |                                                        |
| `close`            | `)`                     |                                                        |
| `quote`            | `'`                     |                                                        |
| `quasiquote`       | `` ` ``                 | lo usan las macros en la etapa 10                      |
| `unquote`          | `,`                     | cuando no le sigue `@`                                 |
| `unquote-splicing` | `,@`                    | un solo token cuando `@` va justo después de `,`       |
| `string`           | `"…"`                   | escapes `\"`, `\\`, `\n`, `\t`; admite saltos de línea |
| `integer`          | `42`, `-7`, `+3`, `007` | ver las reglas de átomos abajo                         |
| `boolean`          | `#t`, `#f`              |                                                        |
| `symbol`           | `list`, `null?`, `+`    | cualquier otro átomo                                   |

- Los **espacios en blanco** son espacio, tabulador, salto de línea (LF) y
  retorno de carro (CR). Separan tokens y por lo demás se ignoran. Cualquier
  otro carácter, incluido el espacio de no separación, puede formar parte de un
  átomo.
- Los **comentarios** empiezan con `;` y llegan al final de la línea. Un `;`
  dentro de una cadena es solo un carácter.
- Los **átomos** son la secuencia más larga de caracteres que no son espacio en
  blanco ni alguno de `(` `)` `'` `` ` `` `,` `"` `;`. Así, `abc"def"` es el
  símbolo `abc` seguido de la cadena `"def"`. Clasifica cada átomo en este
  orden:
  1. Coincide con `[+-]?[0-9]+`, solo con dígitos ASCII → `integer`. Su valor
     debe estar dentro de ±(2^53 − 1), es decir, entre −9007199254740991 y 9007199254740991.
  2. Es `#t` o `#f` → `boolean`. Cualquier otro átomo que empiece con `#` es un
     error (`#true`, `#\a`, `#`).
  3. Todo lo demás → `symbol`. Los símbolos distinguen mayúsculas.
     `1.5`, `1e3`, `0x1F`, `1_000`, `1+` y `-x` son símbolos: este dialecto
     solo tiene enteros.

### Posiciones

Cada token tiene una posición `línea:columna`, ambas desde 1: la de su primer
carácter. La línea aumenta después de cada LF, también los que están dentro de
cadenas y comentarios; la columna vuelve a 1. La columna cuenta
[puntos de código Unicode](https://www.unicode.org/glossary/#code_point "Número que identifica un carácter en el estándar Unicode"), así que `ñ`, `😀`, un
tabulador y un CR ocupan una columna cada uno.

## Salida en modo tokens

Imprime una línea por token, en orden, cada una terminada en LF:

```text
<línea>:<columna> <tipo> <valor>
```

| Tipo                | Valor impreso                                                       |
| ------------------- | ------------------------------------------------------------------- |
| tipos de puntuación | los propios caracteres: `(` `)` `'` `` ` `` `,` `,@`                |
| `integer`           | decimal canónico: sin `+`, sin ceros a la izquierda, `-0` es `0`    |
| `string`            | forma escrita: entre comillas, con `\\`, `\"`, `\n`, `\t` escapados |
| `symbol`            | su nombre                                                           |
| `boolean`           | `#t` o `#f`                                                         |

La forma escrita de una cadena escapa exactamente cuatro caracteres (diagonal
invertida, comilla doble, LF y tabulador); todo lo demás, incluidas letras con
acento y emoji, se imprime tal cual. Un código sin tokens no imprime nada. El
código de salida es 0.

Entrada:

```lisp
;; mode: tokens
(list 12 "a b") ; fin
```

Salida:

```text
2:1 open (
2:2 symbol list
2:7 integer 12
2:10 string "a b"
2:15 close )
```

Una cadena puede abarcar varias líneas; su valor conserva el salto de línea y
el volcado lo vuelve a escapar:

```lisp
;; mode: tokens
"line one
line two" next
```

```text
2:1 string "line one\nline two"
3:11 symbol next
```

## Errores léxicos

Un error léxico detiene todo: **stdout queda vacío** (ni siquiera se imprimen
los tokens válidos anteriores), stderr recibe una línea y el código de salida
es 2.

```text
syntax error at <línea>:<columna>: <mensaje>
```

| Mensaje                | Posición reportada                | Ejemplo            |
| ---------------------- | --------------------------------- | ------------------ |
| `unterminated string`  | la `"` de apertura                | `(display "oops)`  |
| `invalid escape`       | la diagonal invertida             | `"bad \q"`         |
| `invalid literal`      | primer carácter del átomo con `#` | `(#true)`          |
| `integer out of range` | primer carácter del entero        | `9007199254740992` |

Una diagonal invertida justo al final de la entrada deja la cadena sin cerrar.
Si la entrada tiene varios errores léxicos, reporta el primero en el orden del
texto. Para `"\x" "unclosed` la respuesta es
`syntax error at 2:2: invalid escape`.

Estos mensajes, y todos los demás del proyecto, son parte del contrato y son
iguales en todos los lenguajes e idiomas.

## Cómo abordarlo

- Lee primero toda la entrada: la necesitas completa para revisar el modo y
  para cumplir la regla de stdout vacío ante un error.
- Recorre el texto por índice sobre puntos de código y actualiza `línea` y
  `columna` en un solo lugar (un pequeño auxiliar de "avanzar un carácter"
  evita casi todos los errores por uno).
- Produce una lista de registros como `{tipo, valor, línea, columna}` y solo
  después dales formato. La etapa 2 consume la misma lista y la etapa 3
  necesita las posiciones.
- Resuelve los escapes de cadena mientras escaneas: el valor del token es el
  texto decodificado.
- Clasifica los átomos con un patrón anclado, no con el convertidor numérico de
  tu lenguaje: [int() / Number()](ref:number-parsing "Los convertidores numéricos aceptan formas que este dialecto trata como símbolos") aceptan `1_000`, `0x1F` o
  `1e3` en algunos lenguajes. Una
  [expresión regular de coincidencia completa](ref:regex-full-match "Comprueba que todo el texto, no solo un prefijo, coincide con el patrón")
  es la prueba más segura.
- Revisa el rango de enteros con aritmética exacta: los
  [enteros seguros](ref:safe-integer "Enteros que un flotante de 64 bits representa con exactitud; los números de JavaScript solo son exactos hasta 2^53 − 1")
  importan en todos los tracks.
- En JavaScript y TypeScript las cadenas se indexan en unidades UTF-16:
  recórrelas con [el iterador de cadenas](ref:string-iteration "Recorre una cadena de un punto de código Unicode a la vez") (`for…of`, `Array.from`).

## Pruébalo localmente

```sh
printf ';; mode: tokens\n42 -7 +3 007 -0\n' | python3 main.py
printf ';; mode: tokens\n"bad \\q"\n' | python3 main.py; echo "exit=$?"
```

Cambia `python3 main.py` por el comando de tu plantilla (`node src/index.js` o
`node src/index.ts`). El segundo comando debe imprimir
`syntax error at 2:6: invalid escape` en stderr y `exit=2`.

## Cuando una prueba falla

- **Una columna sale uno más alta después de un emoji:** estás contando
  unidades UTF-16.
- **`1_000` o `0x1F` salieron como `integer`:** los aceptó el convertidor del
  lenguaje; clasifica primero con el patrón.
- **`+3` se imprimió como `+3` o `007` como `007`:** imprime el valor del
  entero, no su texto.
- **Las posiciones después de una cadena de varias líneas están mal:**
  actualiza el contador de líneas también dentro de cadenas.
- **Se imprimieron tokens antes de un error de sintaxis:** tokeniza todo y
  luego imprime.
- **`, @e` se volvió `unquote-splicing`:** solo `,@` sin nada en medio es un
  único token.

## Criterios de aceptación

- [ ] Vuelca una lista con una cadena y descarta el comentario.
- [ ] Las posiciones avanzan entre líneas, tabuladores y finales CRLF.
- [ ] Los comentarios llegan al fin de línea, nunca dentro de cadenas.
- [ ] Los enteros con signo y ceros a la izquierda se imprimen canónicos.
- [ ] Los tokens que solo parecen números son símbolos.
- [ ] Los escapes de cadena se decodifican y se imprimen en forma canónica.
- [ ] Un salto de línea dentro de una cadena se conserva y avanza la línea.
- [ ] Reconoce quote, quasiquote, unquote y unquote-splicing.
- [ ] Paréntesis, comillas y punto y coma terminan un átomo.
- [ ] Las columnas cuentan puntos de código Unicode, no unidades UTF-16.
- [ ] El modo tokens acepta paréntesis desbalanceados.
- [ ] Un código con solo comentarios no imprime nada.
- [ ] Reporta una cadena sin cerrar en su comilla inicial.
- [ ] Reporta un escape inválido en la diagonal invertida.
- [ ] Rechaza literales `#` distintos de `#t` y `#f`.
- [ ] Rechaza un entero mayor que 2^53 − 1 y no imprime tokens.
- [ ] Reporta el primer error léxico en orden de aparición.
