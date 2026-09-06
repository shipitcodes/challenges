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

Reconoce cadenas delimitadas por comillas dobles. El resultado debe contener los caracteres decodificados, no el texto de sus escapes.

## Dos clases de carácter

Un carácter normal se copia salvo que sea una comilla, una barra invertida o un control U+0000–U+001F. Una barra invertida abre un escape: los ocho escapes cortos de JSON o `\u` seguido por exactamente cuatro dígitos hexadecimales.

Unicode añade una decisión de diseño. Si tu lenguaje representa texto como puntos de código, combina correctamente los pares sustitutos; si usa UTF-16, asegúrate de no aceptar un sustituto aislado. Un escape mal formado nunca debe convertirse silenciosamente en texto.

## Criterios de aceptación

- Acepta cadenas vacías y caracteres Unicode directos.
- Decodifica comillas, barras, controles escapados y `\uXXXX`.
- Rechaza saltos de línea sin escapar, escapes desconocidos y cadenas sin cierre.
- Vuelve a serializar una cadena JSON válida.

Ejecuta `shipcode test --stage 03-cadenas`.
