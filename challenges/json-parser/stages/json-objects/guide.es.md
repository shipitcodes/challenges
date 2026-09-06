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

## Criterios de aceptación

- Acepta objetos vacíos, anidados y combinados con arrays.
- Exige claves de cadena, dos puntos y separadores correctos.
- Ignora únicamente el espacio permitido entre tokens.
- Rechaza todo carácter posterior al valor raíz.

Ejecuta `shipcode test --stage 05-objetos`.
