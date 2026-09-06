## El contrato del proyecto

Tu programa debe leer **un documento JSON por la entrada estándar**. Si es válido, escribe en la salida estándar el mismo valor serializado como JSON compacto y termina con código 0. Si no es válido, no escribas nada en stdout, explica el error en stderr y termina con un código distinto de 0.

El tester ejecuta desde la raíz del proyecto los comandos que declares en `shipcode.yml`:

```yaml
challenge: json-parser
build: tu-comando-de-build # opcional
run: tu-comando-de-ejecucion
```

No uses el parser JSON de la biblioteca estándar ni una dependencia equivalente. Sí puedes usar sus tipos de datos y un serializador al final: lo que estás construyendo es el análisis léxico y sintáctico.

## Tu objetivo

Añade arrays. Después de `[` puede venir `]` o una secuencia de valores separados por comas. Cada elemento vuelve a llamar a tu función general de parseo: ahí aparece la recursión que sostendrá el documento completo.

## Evita la coma permisiva

Modela explícitamente los estados «espero un valor» y «espero coma o cierre». Así rechazarás de forma natural `[1,]`, `[,1]` y `[1 2]`. Salta espacio en cada frontera, no dentro de tokens como los números.

Define también una profundidad máxima razonable o convierte el desbordamiento en un error controlado. La entrada es externa y no debería poder derribar el proceso.

## Aquí aparece la recursión

Un array no necesita una función distinta para cada tipo de elemento. Necesita llamar a la misma operación que ya sabe leer «un valor JSON». Esa función decidirá si el siguiente elemento es literal, número, cadena u otro array. Esto se llama **descenso recursivo**: la estructura de las funciones sigue la estructura de la gramática.

Empieza por el caso vacío porque evita muchos condicionales:

1. consume `[` e ignora espacio;
2. si el siguiente carácter es `]`, devuelve un array vacío;
3. de lo contrario, exige un valor y añádelo;
4. ignora espacio y exige una coma o `]`;
5. después de una coma, vuelve a exigir un valor.

Fíjate en la palabra «exige». Después de una coma no puedes aceptar inmediatamente el cierre; por eso `[1,]` falla de forma natural.

## Estado esperado

Pensar «ahora espero un valor» o «ahora espero separador o cierre» hace el bucle más fácil de razonar. No necesitas una máquina de estados formal: basta con que cada rama deje claro qué símbolo puede venir después.

## Espacio y separadores

El espacio puede aparecer entre tokens: después de `[`, alrededor de un valor, junto a una coma o antes de `]`. No puede aparecer dentro de un número o literal. Centraliza la operación de saltar espacio y úsala en esas fronteras.

## Profundidad

Cada array anidado añade una llamada pendiente. Una entrada creada para abusar del programa podría contener miles de niveles. Define un límite razonable y pasa la profundidad actual a las llamadas recursivas. Superar el límite debe producir un error normal, no derribar el proceso.

## Errores comunes

- Dividir la entrada por comas. Una coma puede pertenecer a un array u objeto anidado.
- Aceptar una coma final.
- Olvidar el array vacío.
- Añadir el elemento al resultado antes de saber que se pudo parsear.
- Saltar espacios dentro de la función de números y aceptar `1 2` como uno solo.

## Cómo depurarlo

Dibuja el árbol de `[1,[true,null]]`: un array raíz con dos elementos; el segundo es otro array con dos elementos. Si falla, registra profundidad, cursor y estado esperado en cada entrada y salida de la función de array.

## Checklist antes de los tests

Prueba `[]`, `[1]`, `[null, true, "x"]`, `[[1], []]`, `[1,]`, `[,1]`, `[1 2]` y `[1}`.

## Criterios de aceptación

- Acepta el array vacío, valores mezclados y anidamiento.
- Permite espacio alrededor de valores, comas y corchetes.
- Rechaza comas finales, elementos ausentes y cierres incorrectos.
- Conserva el orden de los elementos.

Ejecuta `shipcode test --stage 04-arrays`.
