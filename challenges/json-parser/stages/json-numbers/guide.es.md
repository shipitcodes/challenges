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

Añade números siguiendo la gramática de JSON: signo opcional, parte entera, fracción opcional y exponente opcional. Convierte el lexema al tipo numérico de tu lenguaje solo después de haber validado su forma.

## Las fronteras importan

JSON no permite `+1`, `.5`, `01`, `1.`, `NaN` ni `Infinity`. El cero inicial es un caso especial: o el entero es exactamente cero o empieza entre 1 y 9 y continúa con dígitos.

Haz que cada parte avance el cursor solo cuando ha reconocido lo que exige. Si aparece un punto, debe existir al menos un dígito después; si aparece `e` o `E`, el exponente también necesita dígitos aunque tenga signo.

## Lee la regla como un camino

Un número JSON no es «cualquier cosa que tu lenguaje pueda convertir a número». Tiene piezas en un orden fijo:

1. un signo menos opcional;
2. una parte entera obligatoria;
3. una fracción opcional: punto y al menos un dígito;
4. un exponente opcional: `e` o `E`, signo opcional y al menos un dígito.

El texto exacto que ocupa un número se llama **lexema**. Primero valida el lexema con estas reglas y solo después conviértelo al tipo numérico de tu lenguaje. Así evitas que una función permisiva acepte `+1`, `01` o `1.`.

## Implementación incremental

1. Acepta `0` y los enteros del 1 al 9.
2. Permite más dígitos después de un primer dígito entre 1 y 9.
3. Añade el signo menos y exige que después comience un entero.
4. Añade la fracción; si aparece el punto, exige al menos un dígito.
5. Añade el exponente con la misma regla: si aparece `e`, ya no puede quedar incompleto.
6. Convierte el tramo consumido y verifica que el resto pertenece al documento, no al número.

Después de cada paso prueba un caso que debe pasar y uno que debe fallar. Por ejemplo, al añadir fracciones usa `1.5` y `1.` antes de continuar con exponentes.

## Casos que suelen confundir

- `0` es válido, pero `00` y `01` no.
- `-0` es válido.
- `.5` no es válido: falta la parte entera.
- `1.` no es válido: falta un dígito después del punto.
- `1e3`, `1E+3` y `1e-3` son válidos; `1e` y `1e+` no.
- `NaN` e `Infinity` existen en algunos lenguajes, pero no forman parte de JSON.

## Separar responsabilidades

Una función puede localizar el final del lexema y otra convertirlo. Si la conversión falla por rango o precisión, devuelve un error controlado. No necesitas preservar para siempre la forma escrita original, pero la salida debe representar razonablemente el mismo valor dentro de las capacidades del tipo elegido.

## Cómo depurarlo

Cuando falle un número, anota qué pieza estabas leyendo: signo, entero, fracción o exponente. Revisa dónde quedó el cursor. Los bugs de esta etapa suelen ser una condición que avanzó una vez de más o una parte opcional que se aceptó aun estando incompleta.

## Checklist antes de los tests

Prueba `0`, `-42`, `3.14`, `6.02e23`, `01`, `+1`, `.5`, `1.`, `1e` y `1e-2x`. El último caso también comprueba que no ignores contenido sobrante.

## Criterios de aceptación

- Acepta enteros negativos, fracciones y exponentes.
- Rechaza ceros iniciales y partes incompletas.
- Consume el número completo y deja el cursor justo después.
- Conserva un resultado numérico razonable para el tipo elegido.

Ejecuta `shipcode test --stage 02-numeros` cuando tus casos de borde ya fallen de forma controlada.
