## Tu punto de partida

Esta es la primera etapa práctica. Al terminarla tendrás el esqueleto que sostendrá todo el parser: un cursor que recorre la entrada, el manejo del espacio en blanco, los tres literales `null`, `true` y `false`, y errores con mensajes exactos.

## El contrato de entrada y salida

Tu programa recibe **un documento JSON completo por stdin**, en UTF-8. No recibe argumentos ni archivos.

- **Documento válido**: escribe su forma canónica en stdout, seguida de un salto de línea (`\n`), y termina con código 0. En esta etapa la forma canónica de un literal es el propio literal: la entrada `true` produce exactamente `true` y un salto de línea.
- **Documento inválido**: no escribe nada en stdout, escribe una línea en stderr con el formato `error: <mensaje>` y termina con código 1.

| stdin                    | stdout | stderr                                        | código |
| ------------------------ | ------ | --------------------------------------------- | ------ |
| `null`                   | `null` |                                               | 0      |
| espacio, `true`, espacio | `true` |                                               | 0      |
| `nul`                    |        | `error: invalid literal`                      | 1      |
| `null true`              |        | `error: expected end of input, found 't'`     | 1      |
| (vacío)                  |        | `error: expected a value, found end of input` | 1      |

Las pruebas de esta etapa revisan stdout completo, el código de salida y que stderr contenga el mensaje con su salto de línea final. En la última etapa añadirás la posición (`error: line 1, column 1: invalid literal`); como el mensaje sigue al final de la línea, estas pruebas seguirán pasando.

## Tu starter

La plantilla de tu lenguaje ya hace el trabajo de entrada y salida:

1. lee todos los bytes de stdin y los decodifica como UTF-8;
2. llama a `parse`, que debe convertir el texto en tus propios valores;
3. llama a `canonical`, que debe escribir un valor en forma canónica;
4. imprime el resultado con un salto de línea, o bien captura el error del proyecto y escribe `error: <mensaje>` en stderr con código 1.

`parse` y `canonical` todavía no hacen nada: lanzan un error `implementa ...`. Por eso **todas las pruebas fallan al principio, a propósito**. El README de la plantilla explica sus archivos.

| Track      | Archivo principal | build (una vez)                                                                   | run                             |
| ---------- | ----------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| TypeScript | `src/index.ts`    | (ninguno)                                                                         | `node src/index.ts`             |
| Python     | `main.py`         | (ninguno)                                                                         | `python3 main.py`               |
| Go         | `main.go`         | `go build -o .shipcode/json-parser .`                                             | `./.shipcode/json-parser`       |
| Java       | `src/Main.java`   | `mkdir -p .shipcode/build && javac -encoding UTF-8 -d .shipcode/build src/*.java` | `java -cp .shipcode/build Main` |

Shipcode ejecuta esos mismos comandos, declarados en `shipcode.yml`, desde la raíz del proyecto.

## Modelo mental: un cursor sobre caracteres

Un parser no pregunta si la entrada _contiene_ una palabra. Consume caracteres desde una posición y solo tiene éxito si reconoce el token completo.

Guarda el texto y un **cursor**: el número del carácter que estás leyendo. Te conviene trabajar sobre una lista de [puntos de código](ref:code-points "Cómo obtener los caracteres Unicode de una cadena en tu lenguaje"), es decir, caracteres Unicode, y no sobre bytes ni sobre unidades UTF-16. Así cada carácter ocupa una sola posición, y la columna que calcularás al final saldrá sola:

- Python: un `str` ya se indexa por puntos de código.
- Go: convierte con `[]rune(texto)`.
- Java: usa `texto.codePoints().toArray()`.
- TypeScript: usa `Array.from(texto)`.

## Palabras nuevas de esta etapa

- **Literal**: un valor que se escribe exactamente como lo define el lenguaje. En JSON son `null`, `true` y `false`.
- **Cursor**: el índice del carácter actual. Cuando coincide con la longitud del texto, llegaste al final.
- **Consumir**: comprobar uno o varios caracteres y mover el cursor después de ellos.
- **Token**: una unidad reconocible del texto, como `true` o `[`.

## Las reglas de esta etapa

**Espacio en blanco.** JSON solo permite cuatro caracteres de [espacio](https://www.rfc-editor.org/rfc/rfc8259#section-2 "RFC 8259, sección 2: espacio permitido entre tokens"): espacio (U+0020), tabulador (U+0009), salto de línea (U+000A) y retorno de carro (U+000D). Puede aparecer antes y después del valor raíz. Cualquier otro carácter invisible, como el salto de página U+000C, no es espacio.

**Literales.** Si el carácter actual es `t`, `f` o `n`, la palabra que empieza ahí debe ser exactamente `true`, `false` o `null`, según esa letra. Si no lo es, el error es `invalid literal` y se detecta en la **primera letra** de la palabra. Las mayúsculas cuentan: `True` no empieza con `t`, así que su error es otro (ver la tabla).

**Fin del documento.** Después del valor, salta el espacio. Si todavía queda un carácter, el documento tiene contenido sobrante.

## Mensajes de error de esta etapa

| Situación                                  | Mensaje                                | Dónde se detecta               |
| ------------------------------------------ | -------------------------------------- | ------------------------------ |
| Se esperaba un valor y la entrada terminó  | `expected a value, found end of input` | al final de la entrada         |
| Se esperaba un valor y hay otro carácter   | `expected a value, found <c>`          | en ese carácter                |
| La palabra no es `true`, `false` ni `null` | `invalid literal`                      | en la primera letra            |
| Quedan caracteres después del valor raíz   | `expected end of input, found <c>`     | en el primer carácter sobrante |

`<c>` describe lo que encontraste, siempre con la misma regla:

- un carácter de control, de U+0000 a U+001F, se escribe como `U+` y cuatro dígitos hexadecimales en mayúsculas: `U+000C`;
- cualquier otro carácter se escribe completo entre comillas simples, sin escaparlo: `'T'`, `'x'`, `'é'`.

Guarda desde ahora la posición donde detectas cada error. La usarás en la última etapa para calcular línea y columna.

## Construye una pieza a la vez

1. Convierte el texto en una lista de caracteres y crea un cursor que empiece en 0.
2. Crea una operación que mire el carácter actual sin avanzar y que responda «fin de entrada» sin fallar.
3. Crea otra que salte únicamente los cuatro espacios de JSON.
4. Reconoce `null`: compara la palabra completa desde el cursor y avanza solo cuando coincida.
5. Repite la idea para `true` y `false`.
6. Después del valor, salta el espacio y exige el final del texto.
7. Lanza tus errores con el tipo de error del starter para que lleguen a stderr con código 1.
8. Escribe la parte de `canonical` que imprime los tres literales.

## Sigue el cursor en papel

Para `true` (espacio, `true`, espacio):

- empieza en 0;
- salta un espacio y queda en 1;
- reconoce `true` y queda en 5;
- salta el espacio final y queda en 6, justo al final: éxito.

Haz el mismo ejercicio con `truex`. El cursor se detiene en 4, delante de `x`. Como ya no hay espacio que saltar y no llegaste al final, el error es `expected end of input, found 'x'`.

## Errores comunes

- Usar una búsqueda como «el texto contiene `true`». Eso aceptaría `xtrue`.
- Usar `strip()`, `trim()`, `TrimSpace` o `isspace()`: quitan más caracteres que los cuatro de JSON, incluido U+000C.
- Aceptar `True` o `NULL`. JSON distingue mayúsculas de minúsculas.
- Mover el cursor antes de saber que el literal está completo.
- Imprimir el mensaje de error en stdout o imprimir algo en stdout antes de fallar.

## Cómo probar en tu computadora

Desde la raíz del proyecto, después del `build` si tu lenguaje lo tiene, envía una entrada con `printf` y revisa el código de salida. Ejemplo con Python; cambia `python3 main.py` por el `run` de tu track:

```sh
printf ' true ' | python3 main.py; echo "exit=$?"
printf 'truex' | python3 main.py; echo "exit=$?"
printf '\fnull' | python3 main.py; echo "exit=$?"
printf '' | python3 main.py; echo "exit=$?"
```

Cuando todo se comporte como en las tablas, ejecuta `shipcode test`.

## Cómo depurarlo

- **stdout no coincide** aunque el valor sea correcto: revisa que imprimas exactamente un salto de línea al final y nada más.
- **Falla `form-feed-is-not-whitespace`**: estás saltando más que los cuatro espacios de JSON.
- **El mensaje casi coincide**: compara letra por letra, incluidas las comillas simples alrededor del carácter.
- Mientras desarrollas, escribe en stderr el cursor y el carácter actual; retira esos mensajes antes de entregar.

## Criterios de aceptación

- `null` produce `null`.
- `true` produce `true`.
- `false` seguido de un salto de línea produce `false`.
- Los cuatro espacios de JSON alrededor del valor se ignoran.
- Un documento vacío falla con `expected a value, found end of input`.
- Un documento que solo tiene espacios falla con el mismo mensaje.
- `nul` falla con `invalid literal`.
- `True` falla con `expected a value, found 'T'`.
- `null true` falla con `expected end of input, found 't'`.
- `truex` falla con `expected end of input, found 'x'`.
- Un salto de página antes de `null` falla con `expected a value, found U+000C`.

En todos los errores stdout queda vacío y el código de salida es 1.
