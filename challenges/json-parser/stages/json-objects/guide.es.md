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

Implementa objetos: una clave siempre es una cadena, después viene dos puntos y después cualquier valor JSON. Los miembros se separan con comas y el objeto vacío es válido.

## Decisiones observables

JSON permite claves repetidas aunque no define qué significado tienen. Para este proyecto conserva la última; documenta esa decisión. El orden de salida de las claves no se evalúa semánticamente, pero tu serialización debe seguir siendo JSON válido.

Ahora tu función de valor cubre los siete comienzos posibles: `n`, `t`, `f`, número, comilla, corchete y llave. Cualquier otro carácter es un error con posición útil.

## Un objeto es una secuencia con reglas extra

La estructura se parece a la de un array, pero cada miembro tiene tres piezas: una clave de cadena, dos puntos y un valor. «Clave de cadena» significa que `{"x":1}` es válido y `{x:1}` no.

Construye el flujo en este orden:

1. consume `{` e ignora espacio;
2. acepta `}` como objeto vacío;
3. exige una cadena y úsala como clave;
4. ignora espacio y exige `:`;
5. ignora espacio y parsea cualquier valor;
6. guarda el par únicamente cuando ambas partes sean válidas;
7. exige una coma o `}`; después de una coma vuelve a exigir una clave.

Reutiliza tu parser de cadenas para las claves y tu parser general para los valores. Duplicar esas reglas suele crear diferencias difíciles de detectar.

## El árbol completo

Con objetos ya puedes representar cualquier documento JSON. Por ejemplo, en `{"user":{"active":true},"roles":["admin"]}`, el valor raíz es un objeto; uno de sus valores es otro objeto y el otro es un array. Todos se resuelven llamando recursivamente a la misma función de valor.

## Claves repetidas

La especificación permite que aparezcan, pero no garantiza cómo las interpretará otro sistema. Para que el proyecto tenga una conducta concreta, conserva el último valor. Ejemplo: `{"x":1,"x":2}` produce una estructura donde `x` vale 2. Documenta esta decisión en tu README.

## Errores comunes

- Permitir claves sin comillas o con comillas simples.
- Olvidar los dos puntos o aceptar más de uno.
- Reutilizar la lógica de comas de arrays sin exigir una nueva clave.
- Dar por terminado el documento al cerrar el objeto raíz y no revisar contenido sobrante.
- Comparar texto serializado suponiendo que todos los mapas conservan el mismo orden.

## Cómo depurarlo

Prueba primero `{}`, luego un solo par y después añade una estructura anidada. Ante un error, identifica si esperabas clave, dos puntos, valor, coma o cierre. Ese dato también hará mejores tus mensajes finales.

## Checklist antes de los tests

Prueba `{}`, `{"a":1}`, objetos con espacio, un objeto dentro de otro, un array dentro de un objeto, `{a:1}`, `{"a" 1}`, `{"a":}`, `{"a":1,}` y `{}[]`.

## Criterios de aceptación

- Acepta objetos vacíos, anidados y combinados con arrays.
- Exige claves de cadena, dos puntos y separadores correctos.
- Ignora únicamente el espacio permitido entre tokens.
- Rechaza todo carácter posterior al valor raíz.

Ejecuta `shipcode test --stage 05-objetos`.
