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

## Dos representaciones distintas

No confundas el texto JSON con el valor resultante. El texto `"hola\n mundo"` contiene una barra y una letra `n`, pero el valor construido contiene un salto de línea. Tu parser debe **decodificar** el escape mientras avanza.

Una estrategia clara es mantener un acumulador para el resultado. Después de consumir la comilla inicial, repite:

1. si ves una comilla, la cadena terminó;
2. si ves una barra invertida, lee un escape;
3. si ves un carácter de control, devuelve error;
4. en cualquier otro caso, añade el carácter y avanza.

Si llegas al final sin la comilla de cierre, la cadena está incompleta.

## Escapes cortos

JSON reconoce `\"`, `\\`, `\/`, `\b`, `\f`, `\n`, `\r` y `\t`. Una secuencia como `\x` debe fallar aunque tu lenguaje la acepte en sus propios strings. Aquí estás leyendo sintaxis JSON, no sintaxis del archivo fuente de tu lenguaje.

## Unicode sin magia

`\uXXXX` contiene exactamente cuatro dígitos hexadecimales. Hexadecimal usa 0–9, a–f y A–F. Algunos caracteres fuera del plano básico se escriben como dos escapes relacionados, llamados **par sustituto**. Si tu lenguaje ya itera por puntos de código Unicode, averigua qué representación entrega al leer el texto; si usa unidades UTF-16, necesitarás combinar el par. En ambos casos, un sustituto aislado debe producir error.

No intentes resolver Unicode, escapes y cierre de cadena en el mismo cambio. Haz primero strings simples, luego escapes cortos, después `\uXXXX` y al final pares sustitutos.

## Errores comunes

- Conservar `\n` como dos caracteres en el valor resultante.
- Aceptar comillas simples. JSON solo delimita cadenas con comillas dobles.
- Permitir un salto de línea literal dentro de la cadena.
- Olvidar que una barra invertida al final deja un escape incompleto.
- Contar bytes cuando la biblioteca de tu lenguaje expone caracteres, o al revés, sin decidir cuál unidad usa el cursor.

## Cómo depurarlo

Usa strings muy cortos y observa el valor acumulado después de cada carácter. Cuando pruebes Unicode, muestra temporalmente los puntos de código en formato hexadecimal; suele ser más claro que mirar el carácter renderizado.

## Checklist antes de los tests

Prueba `""`, `"hola"`, una cadena con `\n`, `"\u0048ola"`, una comilla escapada, `"\x20"`, un salto real sin escapar y una cadena sin cierre.

## Criterios de aceptación

- Acepta cadenas vacías y caracteres Unicode directos.
- Decodifica comillas, barras, controles escapados y `\uXXXX`.
- Rechaza saltos de línea sin escapar, escapes desconocidos y cadenas sin cierre.
- Vuelve a serializar una cadena JSON válida.

Ejecuta `shipcode test --stage 03-cadenas`.
