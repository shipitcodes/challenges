## Lo que ya tienes y lo que sigue

Ya sabes leer todos los valores sencillos: literales, números exactos y cadenas. Ahora llega la primera estructura que contiene otros valores: el [array](https://www.rfc-editor.org/rfc/rfc8259#section-5 "RFC 8259, sección 5: arrays"). Después de `[` puede venir `]` o una secuencia de valores separados por comas.

## Aquí aparece la recursión

Un array no necesita una función distinta para cada tipo de elemento. Llama a la misma operación que ya sabe leer «un valor JSON», y esa función decide si el siguiente elemento es un literal, un número, una cadena u **otro array**. Esto se llama **descenso recursivo**: la estructura de tus funciones sigue la estructura de la gramática.

```mermaid
---
title: Recorrido de un array
---
flowchart LR
  abre["consume el corchete inicial"] --> vacio{"¿sigue un corchete de cierre?"}
  vacio -- "sí" --> listo["array vacío"]
  vacio -- "no" --> valor["exige un valor"]
  valor --> separador{"¿coma o cierre?"}
  separador -- "coma" --> valor
  separador -- "cierre" --> completo["array completo"]
  separador -- "otro" --> error["error"]
```

Fíjate en la palabra «exige». Después de una coma no puedes aceptar el cierre de inmediato; por eso `[1,]` falla de forma natural. Piensa en dos estados: «espero un valor» y «espero una coma o el cierre».

## Espacio y separadores

El espacio puede aparecer entre tokens: después de `[`, alrededor de cada valor, junto a una coma y antes de `]`. Nunca aparece dentro de un número o un literal. Usa tu operación de saltar espacio en esas fronteras y en ningún otro lugar.

No dividas el texto por comas: una coma puede estar dentro de una cadena, como en `["a,b"]`, o de un array anidado.

## La forma canónica de un array

La impresora escribe `[`, los elementos **en su orden original** separados por `,` y `]`, sin espacios. Cada elemento usa su propia forma canónica. Los arrays no se ordenan y conservan los elementos repetidos:

```text
entrada: [ null , true,false , -1.50 , "x" ]
salida:  [null,true,false,-1.5,"x"]
```

## Mensajes de error de esta etapa

| Situación                                    | Mensaje                          | Dónde se detecta |
| -------------------------------------------- | -------------------------------- | ---------------- |
| Después de `[` o de una coma no hay un valor | `expected a value, found <c>`    | en ese carácter  |
| Después de un elemento no hay coma ni cierre | `expected ',' or ']', found <c>` | en ese carácter  |

`<c>` puede ser `end of input`, por ejemplo en `[1, 2`. Un corchete de cierre que sobra al final del documento ya lo cubre la regla de la primera etapa: `[1]]` falla con `expected end of input, found ']'`.

## Profundidad

Cada array anidado añade una llamada recursiva pendiente. En la última etapa limitarás la profundidad para que una entrada hostil con miles de `[` no derribe tu programa. Por ahora basta con que la recursión funcione para unos cuantos niveles.

## Construye una pieza a la vez

1. Envía `[` desde tu función de valor a una nueva función de arrays.
2. Resuelve primero el array vacío: evita muchos condicionales.
3. Lee un elemento con tu función general de valor y guárdalo solo si se pudo leer.
4. Exige una coma o el cierre; después de una coma, exige otro valor.
5. Escribe la parte de `canonical` que imprime arrays llamándose a sí misma para cada elemento.

## Errores comunes

- Aceptar una coma final o una coma inicial.
- Olvidar el array vacío.
- Saltar espacio dentro de la función de números y aceptar `[1 2]` como un solo número.
- Ordenar o eliminar duplicados: los arrays conservan su orden.

## Cómo probar en tu computadora

Cambia `python3 main.py` por el `run` de tu track:

```sh
printf '%s' '[ [], [1, [2, [3]]], [[]] ]' | python3 main.py
printf '%s' '["a,b", "]"]' | python3 main.py
printf '%s' '[1 2]' | python3 main.py; echo "exit=$?"
```

Las salidas esperadas son `[[],[1,[2,[3]]],[[]]]`, `["a,b","]"]` y el error `expected ',' or ']', found '2'` con `exit=1`. Después ejecuta `shipcode test`.

## Cómo depurarlo

Dibuja el árbol de `[1,[true,null]]`: un array raíz con dos elementos; el segundo es otro array con dos elementos. Si algo falla, escribe en stderr la profundidad, el cursor y el estado esperado al entrar y salir de tu función de arrays.

- **`trailing-comma` pasa como válido**: después de la coma aceptas el cierre.
- **`delimiters-inside-strings` falla**: estás buscando comas o corchetes en el texto en lugar de usar el parser de cadenas.
- **`multiline-whitespace` falla**: te falta saltar espacio en alguna frontera.

## Criterios de aceptación

- `[]` produce `[]`.
- Un array con todos los valores anteriores se escribe sin espacios y con números canónicos.
- Los arrays anidados en varios niveles se conservan.
- El espacio y los saltos de línea entre tokens se ignoran.
- Se conservan el orden y los elementos repetidos.
- Las comas y los corchetes dentro de cadenas no se confunden con separadores.
- `[1,]` falla con `expected a value, found ']'`.
- `[,1]` falla con `expected a value, found ','`.
- `[1 2]` falla con `expected ',' or ']', found '2'`.
- `[1, 2` falla con `expected ',' or ']', found end of input`.
- `[1}` falla con `expected ',' or ']', found '}'`.
- `[1]]` falla con `expected end of input, found ']'`.

En todos los errores stdout queda vacío y el código de salida es 1. Las pruebas de las etapas anteriores deben seguir pasando.
