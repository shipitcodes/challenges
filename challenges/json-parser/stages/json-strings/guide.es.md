## Lo que ya tienes y lo que sigue

Tu parser ya reconoce literales y números exactos. Ahora tu función de valor aprende otro comienzo: una comilla doble `"` abre una [cadena](https://www.rfc-editor.org/rfc/rfc8259#section-7 "RFC 8259, sección 7: cadenas y escapes"). Vas a decodificar su contenido y, al imprimir, volver a escribirlo con un escapado canónico.

## Texto JSON y valor resultante

No confundas el texto con el valor. El texto `"hola\nmundo"` contiene una barra invertida y una letra `n`; el valor construido contiene un salto de línea real. Tu parser **decodifica** los escapes mientras avanza y guarda solo el valor. La impresora canónica, al final, decide cómo escribirlo de nuevo.

Después de consumir la comilla inicial, repite:

1. si la entrada terminó, la cadena no tiene cierre;
2. si ves `"`, la cadena terminó: consúmela;
3. si ves un carácter de control (U+0000 a U+001F), es un error: dentro de una cadena deben ir escapados;
4. si ves `\`, lee un escape;
5. en cualquier otro caso, agrega el carácter al valor y avanza.

## Los escapes

| Escape       | Valor que produce                      |
| ------------ | -------------------------------------- |
| `\"`         | comilla doble                          |
| `\\`         | barra invertida                        |
| `\/`         | barra `/`                              |
| `\b`         | U+0008                                 |
| `\f`         | U+000C                                 |
| `\n`         | U+000A                                 |
| `\r`         | U+000D                                 |
| `\t`         | U+0009                                 |
| `\u` + 4 hex | el carácter con ese código hexadecimal |

Cualquier otra letra después de `\` es un error, aunque tu lenguaje la acepte en sus propias cadenas: aquí lees sintaxis JSON, no la de tu archivo fuente.

`\uXXXX` exige **exactamente cuatro dígitos hexadecimales**: `0` a `9`, `a` a `f` o `A` a `F`. Revisa tú mismo los cuatro caracteres antes de convertirlos con [la conversión hexadecimal de tu lenguaje](ref:hex-conversion "Convierte cuatro dígitos hexadecimales ya validados en un número"). Esas funciones son permisivas: `int("+041", 16)` en Python y `Integer.parseInt("+041", 16)` en Java aceptan el signo, y `parseInt("00g1", 16)` en JavaScript se detiene en la `g` y devuelve 0 sin quejarse.

## Unicode y pares sustitutos

Un escape `\uXXXX` solo puede escribir códigos de U+0000 a U+FFFF. Los caracteres que están más allá, como 🚀 (U+1F680), se escriben con **dos** escapes seguidos que forman un [par sustituto](https://www.unicode.org/faq/utf_bom.html#utf16-2 "Unicode: cómo UTF-16 representa un carácter fuera del plano básico con dos unidades") de UTF-16: un sustituto alto, de D800 a DBFF, y uno bajo, de DC00 a DFFF. `"🚀"` es 🚀. El carácter se calcula así:

$$
\text{carácter} = \text{0x10000} + (\text{alto} - \text{0xD800}) \times \text{0x400} + (\text{bajo} - \text{0xDC00})
$$

Las reglas del proyecto:

- un sustituto alto debe ir seguido **inmediatamente** por otro escape `\u` con un sustituto bajo; si no, el error es `invalid surrogate pair`;
- un sustituto bajo que aparece solo también es `invalid surrogate pair`;
- si el segundo escape está mal formado, por ejemplo `\u12`, el error es el suyo: `invalid unicode escape`.

En Python y Go **debes** combinar el par en un solo carácter con [la operación de tu lenguaje](ref:code-point-text "Agrega un punto de código a una cadena"): si agregas las dos mitades por separado, Python no puede codificar la salida en UTF-8 y Go las convierte en U+FFFD. En Java y TypeScript las cadenas ya usan UTF-16, así que agregar las dos mitades funciona, pero igual tienes que validar el par.

## La forma canónica de una cadena

La impresora escribe cada cadena entre comillas dobles y escapa **solo** lo necesario:

| Carácter del valor                             | Se escribe como                                                 |
| ---------------------------------------------- | --------------------------------------------------------------- |
| comilla doble                                  | `\"`                                                            |
| barra invertida                                | `\\`                                                            |
| U+0008, U+0009, U+000A, U+000C, U+000D         | `\b`, `\t`, `\n`, `\f`, `\r`                                    |
| otro control de U+0000 a U+001F                | `\u00` y dos dígitos hexadecimales en minúsculas, como `\u001f` |
| cualquier otro, incluidos `/`, acentos y emoji | el propio carácter, en UTF-8                                    |

Así, la entrada `"Hola \/ ñ"` produce `"Hola / ñ"`, y `"\u001F"` produce `"\u001f"`.

## Mensajes de error de esta etapa

| Situación                                                            | Mensaje                                        | Dónde se detecta                        |
| -------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| La entrada termina dentro de la cadena, también justo después de `\` | `unterminated string`                          | en la comilla inicial                   |
| Un control U+0000 a U+001F sin escapar                               | `unescaped control character U+00XX in string` | en ese carácter                         |
| `\` seguida de una letra que no es un escape                         | `invalid escape sequence`                      | en la barra invertida                   |
| `\u` sin cuatro dígitos hexadecimales, aunque la entrada termine     | `invalid unicode escape`                       | en la barra invertida de ese escape     |
| Un sustituto alto sin su bajo, o un bajo aislado                     | `invalid surrogate pair`                       | en la barra invertida del primer escape |

En `unescaped control character`, `U+00XX` usa la misma regla que `<c>`: cuatro dígitos hexadecimales en mayúsculas, como `U+0009`. Las comillas simples no abren una cadena: `'hola'` falla con `expected a value, found '''`.

## Construye una pieza a la vez

1. Cadenas simples: comilla inicial, caracteres normales y comilla final.
2. El error de cadena sin cierre y el de control sin escapar.
3. Los ocho escapes cortos.
4. `\uXXXX` con validación de los cuatro dígitos.
5. Pares sustitutos.
6. La parte de `canonical` que escribe cadenas.

No intentes resolver todo en el mismo cambio: cada paso tiene su propia prueba.

## Errores comunes

- Conservar `\n` como dos caracteres en el valor.
- Escribir `\/` en la salida: la forma canónica deja `/` sin escapar.
- Escribir `\u001F` en mayúsculas: la salida usa minúsculas.
- Escapar caracteres no ASCII como `ñ`: la salida los escribe tal cual.
- Usar la conversión hexadecimal sin validar los cuatro caracteres.

## Cómo probar en tu computadora

Usa `printf '%s'` para que la terminal no interprete tus barras invertidas. Cambia `python3 main.py` por el `run` de tu track:

```sh
printf '%s' '"Hola \/ ñ"' | python3 main.py
printf '%s' '"🚀"' | python3 main.py
printf '%s' '"\x41"' | python3 main.py; echo "exit=$?"
```

Las salidas esperadas son `"Hola / ñ"`, `"🚀"` y el error `invalid escape sequence` con `exit=1`. Después ejecuta `shipcode test`.

## Cómo depurarlo

Usa cadenas muy cortas. Cuando pruebes Unicode, escribe temporalmente en stderr los códigos en hexadecimal; suele ser más claro que mirar el carácter dibujado.

- **`surrogate-pairs` produce caracteres raros o un error de codificación**: estás agregando las dos mitades por separado.
- **`signed-unicode` o `non-hex-unicode` pasan como válidos**: confías en la conversión hexadecimal sin validar.
- **`control-characters` falla**: revisa las mayúsculas y la forma corta `\n`.

## Criterios de aceptación

- `""` produce `""`.
- Los caracteres UTF-8 directos, como `ñ` y `🚀`, se copian sin escapar.
- Los ocho escapes cortos se decodifican y la salida escribe `/` sin escapar.
- `\uXXXX` se decodifica en el carácter que representa.
- Los controles se vuelven a escapar en forma canónica: `\u0000`, `\u001f` y `\n`.
- Los pares sustitutos se combinan en un solo carácter, en minúsculas o mayúsculas.
- Una cadena sin cierre falla con `unterminated string`.
- Un tabulador sin escapar falla con `unescaped control character U+0009 in string`.
- `\x` falla con `invalid escape sequence`.
- `\u00g1` falla con `invalid unicode escape`.
- `\u+041` falla con `invalid unicode escape`.
- Un sustituto alto sin pareja falla con `invalid surrogate pair`.
- Un sustituto bajo aislado falla con `invalid surrogate pair`.
- `'hola'` falla con `expected a value, found '''`.

En todos los errores stdout queda vacío y el código de salida es 1. Las pruebas de las etapas anteriores deben seguir pasando.
