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

## Criterios de aceptación

- Acepta el array vacío, valores mezclados y anidamiento.
- Permite espacio alrededor de valores, comas y corchetes.
- Rechaza comas finales, elementos ausentes y cierres incorrectos.
- Conserva el orden de los elementos.

Ejecuta `shipcode test --stage 04-arrays`.
