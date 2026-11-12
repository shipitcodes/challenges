## Lo que ya tienes y lo que sigue

Ya tienes un cursor, el manejo del espacio y los tres literales. Ahora tu función de valor aprende un nuevo comienzo: si el carácter actual es `-` o un dígito del 0 al 9, empieza un número. En esta etapa vas a validar su forma, guardarlo **sin perder ningún dígito** y escribirlo en la notación canónica del proyecto.

## La gramática de un número

Un número JSON no es «cualquier cosa que tu lenguaje pueda convertir a número». La [gramática](https://www.rfc-editor.org/rfc/rfc8259#section-6 "RFC 8259, sección 6: gramática de los números JSON") tiene piezas en un orden fijo:

1. un signo menos opcional (no existe el signo `+` inicial);
2. una parte entera obligatoria: `0`, o un dígito del 1 al 9 seguido de más dígitos;
3. una fracción opcional: un punto y al menos un dígito;
4. un exponente opcional: `e` o `E`, un signo `+` o `-` opcional y al menos un dígito.

```mermaid
---
title: Gramática de un número JSON
---
flowchart LR
  menos["- opcional"] --> primero{"primer dígito"}
  primero -- "0" --> cero["entero 0"]
  primero -- "1 a 9" --> enteros["más dígitos"]
  cero --> punto{"¿punto?"}
  enteros --> punto
  punto -- "sí" --> fraccion["uno o más dígitos"]
  punto -- "no" --> e{"¿e o E?"}
  fraccion --> e
  e -- "sí" --> signo["+ o - opcional"]
  signo --> exponente["uno o más dígitos"]
  e -- "no" --> fin["fin del número"]
  exponente --> fin
```

El texto exacto que ocupa un número se llama **lexema**. El número termina en cuanto la gramática ya no puede continuar; lo que siga le toca al resto del parser. Por ejemplo, en `1.5.2` el número es `1.5` y después sobra `.2`.

**Dígito** significa solo los caracteres ASCII `0` a `9`. Funciones como `isdigit()`, `Character.isDigit` o `unicode.IsDigit` aceptan dígitos de otros sistemas de escritura, como `٣`; no las uses aquí.

## Mensajes de error de esta etapa

| Situación                                                          | Mensaje                         | Dónde se detecta                 |
| ------------------------------------------------------------------ | ------------------------------- | -------------------------------- |
| Falta un dígito después de `-`, del punto o del exponente          | `expected a digit, found <c>`   | donde debía estar el dígito      |
| La parte entera empieza con `0` y le sigue otro dígito, como `012` | `leading zeros are not allowed` | en el primer carácter del número |
| El exponente escrito es mayor que 9999                             | `exponent out of range`         | en el primer carácter del número |

`<c>` sigue la regla de la etapa anterior: `end of input`, `U+00XX` para un control o el carácter entre comillas simples. El «primer carácter del número» es el `-` si existe. `+1` y `.5` ni siquiera empiezan un número, así que fallan con el mensaje que ya tienes: `expected a value, found '+'`.

## Un número es un decimal exacto

JSON escribe los números en decimal y no limita su cantidad de dígitos. Si conviertes el lexema a un número de punto flotante, pierdes información: un `double` no puede guardar `12345678901234567890`, y JavaScript lo escribiría como `12345678901234567000`. La especificación advierte de este [problema de interoperabilidad](https://www.rfc-editor.org/rfc/rfc8259#section-6 "Un double de 64 bits solo garantiza unos 15 dígitos significativos").

Por eso, en este proyecto, tu parser guarda cada número como un **decimal exacto** con tres piezas: el signo, los **dígitos significativos** y un exponente. No uses `float()`, `Number()`, `strconv.ParseFloat` ni `Double.parseDouble` para obtener el valor. Si después quieres usar tu parser como librería, puedes ofrecer una conversión a punto flotante para quien la necesite; la salida canónica siempre sale del decimal exacto.

## Cómo se normaliza el decimal

Mientras recorres el lexema, guarda los dígitos de la parte entera, los de la fracción y el valor del exponente escrito. Después:

1. Junta los dígitos enteros y los de la fracción. El exponente efectivo es el exponente escrito menos la cantidad de dígitos de la fracción. Así `1.500` es `1500` por `10` a la `-3`.
2. Quita los ceros a la izquierda. Si no queda ningún dígito, el número es cero.
3. Quita los ceros a la derecha y suma 1 al exponente por cada uno. `1500` por `10` a la `-3` se vuelve `15` por `10` a la `-1`.

El resultado son los dígitos significativos $d_1 d_2 \ldots d_k$ (son $k$ dígitos) y la **posición del punto** $p$, que es $k$ más el exponente final. Con ellos, el valor es:

$$
\pm\, 0.d_1 d_2 \ldots d_k \times 10^{p}
$$

Por ejemplo, `1.5` tiene dígitos `15`, $k = 2$ y $p = 1$; `1000` tiene dígitos `1`, $k = 1$ y $p = 4$; `0.01` tiene dígitos `1` y $p = -1$.

## La notación canónica

El cero se escribe siempre `0`, sin signo, aunque la entrada sea `-0.0`. Un número negativo distinto de cero empieza con `-`. Para el resto, elige la primera fila que se cumpla:

| Caso                   | Condición           | Forma                                                                                                           | Ejemplos                        |
| ---------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Entero                 | $k \le p \le 21$    | los dígitos y después $p - k$ ceros                                                                             | `1000`, `100000000000000000000` |
| Con parte entera       | $0 < p \le 21$      | los primeros $p$ dígitos, un punto y los demás                                                                  | `1.5`, `2.5`                    |
| Menor que 1            | $-6 < p \le 0$      | `0.`, después $-p$ ceros y los dígitos                                                                          | `0.01`, `0.000001`              |
| Notación con exponente | cualquier otro caso | el primer dígito, un punto y el resto si $k > 1$, luego `e`, el signo `+` o `-` y el valor de $p - 1$ sin signo | `1e+21`, `6.02e+23`, `1e-7`     |

Si conoces JavaScript, esta es la misma notación de [Number::toString](https://tc39.es/ecma262/#sec-numeric-types-number-tostring "ECMA-262: algoritmo con el que JavaScript escribe un número"), pero aplicada a tus dígitos exactos y no a un `double`. En la notación con exponente el signo siempre aparece: `1e+21`, nunca `1e21`.

| Entrada                                | Dígitos | $p$ | Salida                                 |
| -------------------------------------- | ------- | --- | -------------------------------------- |
| `1.500`                                | `15`    | 1   | `1.5`                                  |
| `1E3`                                  | `1`     | 4   | `1000`                                 |
| `25e-1`                                | `25`    | 1   | `2.5`                                  |
| `0.0000001`                            | `1`     | -6  | `1e-7`                                 |
| `6.02e23`                              | `602`   | 24  | `6.02e+23`                             |
| `1000000000000000000000`               | `1`     | 22  | `1e+21`                                |
| `0.1000000000000000055511151231257827` | (34)    | 0   | `0.1000000000000000055511151231257827` |

## El límite del exponente

Para que el exponente quepa en un entero normal de cualquier lenguaje, el proyecto fija un límite: el **exponente escrito**, sin contar sus ceros a la izquierda, puede valer como máximo 9999. `-2E-09999` es válido y se escribe `-2e-9999`; `1e10000` falla con `exponent out of range`. Comprueba cuántos dígitos quedan después de quitar los ceros iniciales **antes** de convertirlos a entero con [la conversión de tu lenguaje](ref:int-conversion "Convierte a entero una cadena de dígitos que ya validaste"); así nunca se desborda.

## Construye una pieza a la vez

1. En tu función de valor, envía `-` y los dígitos a una nueva función de números.
2. Acepta `0` y los enteros sin signo; después añade el signo menos.
3. Añade el error de cero inicial.
4. Añade la fracción y, después, el exponente, cada uno con su error de dígito faltante.
5. Guarda las piezas en tu propia estructura de número y normalízalas.
6. Escribe la parte de `canonical` que imprime números, fila por fila de la tabla.

Después de cada paso prueba un caso que debe pasar y uno que debe fallar.

## Errores comunes

- Convertir a punto flotante y perder dígitos o producir `1000.0`, `1e+21` mal escrito o `-0`.
- Saltar espacios dentro del número y aceptar `1 2` como uno solo.
- Aceptar `01` porque tu lenguaje lo convierte sin quejarse.
- Olvidar que el exponente puede tener ceros a la izquierda: `1e0005` vale lo mismo que `1e5`.
- Escribir `1e21` o `6.02e23` sin el signo `+` del exponente.

## Cómo probar en tu computadora

Cambia `python3 main.py` por el `run` de tu track:

```sh
printf '1.500' | python3 main.py
printf '0.0000001' | python3 main.py
printf '12345678901234567890' | python3 main.py
printf '012' | python3 main.py; echo "exit=$?"
```

Las salidas esperadas son `1.5`, `1e-7`, `12345678901234567890` y el error `leading zeros are not allowed` con `exit=1`. Después ejecuta `shipcode test`.

## Cómo depurarlo

- **Un número sale con dígitos de más o de menos al final**: revisa cuándo quitas los ceros y cómo ajustas el exponente.
- **Fallan los casos de frontera** (`small-plain`, `small-exponent`, `large-plain`, `large-exponent`): imprime $k$ y $p$ en stderr y compara con la tabla; casi siempre es un `<` que debía ser `<=`.
- **`exact-integer` o `exact-fraction` fallan**: en algún punto conviertes a punto flotante.
- **`non-ascii-digit` falla**: tu prueba de dígito acepta caracteres que no son ASCII.

## Criterios de aceptación

- `0` produce `0`.
- `-42` produce `-42`.
- `-0.0` produce `0`.
- `1.500` produce `1.5`.
- `1E3` produce `1000`.
- `25e-1` produce `2.5`.
- `0.000001` produce `0.000001`.
- `0.0000001` produce `1e-7`.
- `100000000000000000000` (21 dígitos) se mantiene igual.
- `1000000000000000000000` (22 dígitos) produce `1e+21`.
- `6.02e23` produce `6.02e+23`.
- `12345678901234567890` se mantiene igual.
- `0.1000000000000000055511151231257827` se mantiene igual.
- `-2E-09999` produce `-2e-9999`.
- `1e10000` falla con `exponent out of range`.
- `012` falla con `leading zeros are not allowed`.
- `-` falla con `expected a digit, found end of input`.
- `1.e5` falla con `expected a digit, found 'e'`.
- `+1` falla con `expected a value, found '+'`.
- `-٣` falla con `expected a digit, found '٣'`.

En todos los errores stdout queda vacío y el código de salida es 1. Las pruebas de la etapa anterior deben seguir pasando.
