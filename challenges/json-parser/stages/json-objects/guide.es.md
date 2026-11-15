## Lo que ya tienes y lo que sigue

Tu parser ya lee literales, números, cadenas y arrays anidados. Falta la última estructura: el [objeto](https://www.rfc-editor.org/rfc/rfc8259#section-4 "RFC 8259, sección 4: objetos, miembros y nombres"). Con él podrás leer cualquier documento JSON.

## Un objeto es una secuencia con reglas extra

Se parece a un array, pero cada **miembro** tiene tres piezas: una clave que **siempre** es una cadena, dos puntos y un valor cualquiera. Los miembros se separan con comas y el objeto vacío `{}` es válido. `{"x":1}` es válido; `{x:1}` y `{'x':1}` no lo son.

Con objetos, tu función de valor cubre todos los comienzos posibles: `n`, `t`, `f`, `-` o un dígito, `"`, `[` y `{`. Cualquier otro carácter ya produce `expected a value, found <c>`.

Construye el recorrido en este orden:

1. consume `{` y salta el espacio;
2. acepta `}` como objeto vacío;
3. exige una cadena y úsala como clave;
4. salta el espacio y exige `:`;
5. salta el espacio y lee cualquier valor;
6. guarda el par solo cuando ambas partes sean válidas;
7. exige una coma o `}`; después de una coma, exige otra clave.

Reutiliza tu parser de cadenas para las claves y tu función general para los valores. Duplicar esas reglas suele crear diferencias difíciles de detectar.

## Claves repetidas

La especificación recomienda que las claves no se repitan, pero no prohíbe hacerlo ni dice qué significan. Este proyecto fija una regla concreta: **gana el último valor**. Las claves se comparan **ya decodificadas**, así que en `{"a":1,"b":2,"a":3}` la tercera clave también es `a`:

```text
entrada: {"a": 1, "b": 2, "a": 3}
salida:  {"a":3,"b":2}
```

Guarda los miembros en el mapa o diccionario de tu lenguaje: `dict` en Python, `map` en Go, `HashMap` en Java o `Map` en TypeScript. En TypeScript prefiere `Map` a un objeto simple: un objeto simple trata la clave `__proto__` de forma especial y reordena las claves que parecen números.

## La forma canónica de un objeto

Cada lenguaje recorre sus mapas en un orden distinto, y algunos ni siquiera lo garantizan. Para que la salida no dependa del mapa que elegiste, la impresora **ordena las claves**: escribe `{`, los miembros `"clave":valor` separados por `,` y `}`, sin espacios. La idea es la misma que en el esquema de [JSON canónico](https://www.rfc-editor.org/rfc/rfc8785 "RFC 8785: serialización canónica de JSON (JCS)"), aunque ese estándar ordena por unidades UTF-16 y este proyecto por bytes UTF-8.

El orden es el de los **bytes UTF-8** de cada clave, comparados uno por uno como números sin signo. Si una clave es prefijo de otra, va primero la más corta. Consecuencias:

- la clave vacía `""` va antes que todas;
- las mayúsculas ASCII van antes que las minúsculas: `"B"` antes que `"a"`;
- `"a"` va antes que `"ab"`, y `"ab"` antes que `"b"`;
- los caracteres no ASCII van después de los ASCII, ordenados por su código Unicode.

| Clave | Bytes UTF-8   |
| ----- | ------------- |
| `z`   | `7A`          |
| `é`   | `C3 A9`       |
| `Ａ`  | `EF BC A1`    |
| `😀`  | `F0 9F 98 80` |

Este orden coincide con comparar puntos de código. En Python, `sorted()` sobre cadenas ya lo produce, y en Go `sort.Strings` también, porque las cadenas de Go son bytes UTF-8. En Java y TypeScript **no**: `compareTo` y `sort()` comparan unidades UTF-16, y para ellas `😀` (D83D DE00) va antes que `Ａ` (FF21). Ahí compara los bytes con [la herramienta de tu lenguaje](ref:byte-order "Compara u ordena textos según sus bytes UTF-8"), por ejemplo `Arrays.compareUnsigned` sobre `getBytes(UTF_8)` en Java o `Buffer.compare` en TypeScript.

## Mensajes de error de esta etapa

| Situación                                      | Mensaje                            | Dónde se detecta |
| ---------------------------------------------- | ---------------------------------- | ---------------- |
| Después de `{` o de una coma no hay una cadena | `expected a string key, found <c>` | en ese carácter  |
| Después de la clave no hay `:`                 | `expected ':', found <c>`          | en ese carácter  |
| Después de `:` no hay un valor                 | `expected a value, found <c>`      | en ese carácter  |
| Después de un valor no hay coma ni cierre      | `expected ',' or '}', found <c>`   | en ese carácter  |

Fíjate en `{"a": 1,}`: después de la coma se exige una clave, así que el mensaje es `expected a string key, found '}'`. Y en `{"a": 1 "b": 2}` el carácter encontrado es una comilla doble: `expected ',' or '}', found '"'`.

## Errores comunes

- Permitir claves sin comillas o con comillas simples.
- Olvidar los dos puntos o aceptar más de uno.
- Reutilizar la lógica de comas de arrays sin exigir una nueva clave.
- Comparar claves antes de decodificar sus escapes.
- Ordenar con la comparación por defecto de Java o TypeScript.
- Olvidar escapar las claves: usan la misma forma canónica que cualquier cadena.

## Cómo probar en tu computadora

Cambia `python3 main.py` por el `run` de tu track:

```sh
printf '%s' '{"b": 1, "a": 2, "B": 3}' | python3 main.py
printf '%s' '{"😀": 1, "Ａ": 2}' | python3 main.py
printf '%s' '{"a": 1,}' | python3 main.py; echo "exit=$?"
```

Las salidas esperadas son `{"B":3,"a":2,"b":1}`, `{"Ａ":2,"😀":1}` y el error `expected a string key, found '}'` con `exit=1`. Después ejecuta `shipcode test`.

## Cómo depurarlo

Prueba primero `{}`, luego un solo par y después una estructura anidada. Ante un error, identifica qué esperabas: clave, dos puntos, valor, coma o cierre.

- **`byte-order-unicode` falla y lo demás pasa**: estás ordenando por unidades UTF-16.
- **`duplicate-keys` muestra dos claves `a`**: comparas el texto escrito, no la clave decodificada.
- **`nested-document` falla**: ordena en cada objeto, no solo en la raíz.

## Criterios de aceptación

- `{}` produce `{}`.
- Un miembro se escribe sin espacios.
- Las claves se escriben ordenadas.
- El orden por bytes pone primero la clave vacía, después mayúsculas, y los prefijos antes que las claves más largas.
- Las claves no ASCII se ordenan por bytes UTF-8, también más allá de U+FFFF.
- Una clave repetida conserva su último valor, comparada después de decodificarla.
- Las claves se ordenan en cada nivel de un documento anidado.
- Las claves se escriben con el mismo escapado que los valores.
- El espacio alrededor de claves, dos puntos y valores se ignora.
- `{a: 1}` falla con `expected a string key, found 'a'`.
- `{"a" 1}` falla con `expected ':', found '1'`.
- `{"a":}` falla con `expected a value, found '}'`.
- `{"a": 1,}` falla con `expected a string key, found '}'`.
- `{"a": 1 "b": 2}` falla con `expected ',' or '}', found '"'`.
- `{"a": 1` falla con `expected ',' or '}', found end of input`.

En todos los errores stdout queda vacío y el código de salida es 1. Las pruebas de las etapas anteriores deben seguir pasando.
