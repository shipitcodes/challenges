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

Construye el cursor que recorrerá toda la entrada y reconoce los literales `null`, `true` y `false`. Esta etapa parece pequeña a propósito: aquí decides cómo representar posición, fin de entrada y errores sin mezclar todavía números o estructuras recursivas.

## Modelo mental

Un parser no pregunta si la entrada _contiene_ una palabra. Consume caracteres desde una posición y solo tiene éxito si reconoce el token completo. Después del valor puede haber espacio en blanco, pero ningún otro carácter.

Mantén separadas dos responsabilidades: saltar espacio JSON (solo espacio, tabulador, retorno de carro y salto de línea) y consumir un token exacto. Esa frontera evitará errores cuando lleguen arrays y objetos.

## Criterios de aceptación

- Los tres literales se aceptan y se escriben en su forma canónica.
- El espacio permitido antes y después del documento se ignora.
- Mayúsculas, literales incompletos y contenido sobrante fallan.
- Un fallo devuelve código distinto de 0 y no contamina stdout.

## Antes de ejecutar

Prueba a mano entradas como `true`, `nul` y `false!`. Cuando el comportamiento sea estable, ejecuta `shipcode test --stage 01-valores`.
