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

Tu parser ya cubre la gramática. Ahora hazlo utilizable: errores con línea, columna y causa; límites controlados; lectura completa de stdin; y una batería propia de regresión.

## Un error también es interfaz

Conserva el offset del fallo y deriva línea y columna cuando construyas el diagnóstico. Distingue al menos fin inesperado, token inesperado, escape inválido y profundidad excedida. El contrato solo exige la palabra `error`, pero una persona necesita saber dónde corregir.

Usa un corpus con documentos pequeños válidos e inválidos. Si tu lenguaje trae un serializador JSON, puedes comparar estructuras con él en tests internos, sin usar su parser en la implementación entregada.

## De «funciona» a «se puede usar»

Hasta aquí te concentraste en reconocer la gramática. Ahora no necesitas reescribir el parser: vas a reforzar las decisiones transversales que afectan todas las etapas.

Trabaja en cambios separados:

1. centraliza la creación de errores;
2. guarda siempre la posición donde se detectó el problema;
3. convierte esa posición a línea y columna para mostrarla;
4. distingue categorías de error útiles;
5. añade límites de profundidad y, si lo necesitas, tamaño;
6. reúne casos anteriores en una suite de regresión;
7. documenta las decisiones que otra persona necesitaría para usar o mantener el proyecto.

## Línea, columna y contexto

El **offset** es la distancia desde el inicio del texto. Es cómodo para el parser porque el cursor ya lo conoce. Para una persona, línea y columna son más útiles. Puedes calcularlas al construir el mensaje: cuenta saltos de línea antes del offset y localiza el último salto para obtener la columna.

Incluye un fragmento corto alrededor del error y, si es posible, un indicador visual de la posición. No imprimas todo un documento potencialmente enorme ni datos sensibles sin límite.

Un mensaje como `error en línea 3, columna 8: se esperaba ':' después de la clave` ayuda mucho más que `entrada inválida`.

## Categorías que vale la pena distinguir

- fin de entrada inesperado;
- carácter o token inesperado;
- número inválido;
- escape o Unicode inválido;
- separador o cierre ausente;
- contenido después del valor raíz;
- profundidad o tamaño máximo excedido.

No necesitas crear una jerarquía complicada. Una estructura con posición, categoría y detalle puede ser suficiente.

## Suite de regresión

Una regresión es un comportamiento que funcionaba y se rompe después de un cambio. Conserva ejemplos pequeños de cada etapa y ejecútalos juntos. Organízalos en entradas válidas e inválidas, y añade un caso cada vez que corrijas un bug. El caso debe ser lo más pequeño posible para que revele una sola regla.

Puedes usar el serializador JSON de tu lenguaje para producir la salida. En tests internos también puedes comparar estructuras con herramientas estándar, siempre que la implementación entregada no delegue el parseo a ellas.

## Límites y fallos controlados

Decide y documenta una profundidad máxima. Si lees todo stdin antes de parsear, considera también un tamaño máximo apropiado. Un límite no es un bug si se comunica claramente y termina sin panic, excepción sin manejar o salida parcial.

## Revisión final como usuario

Ejecuta el programa desde una terminal limpia, no solo desde tu editor. Comprueba que lee stdin hasta el final, que stdout contiene exclusivamente JSON válido y que stderr recibe los diagnósticos. Pide a otra persona que ejecute el README: si necesita preguntarte qué comando usar, falta documentación.

## Checklist antes de la suite completa

- Todos los casos válidos de etapas anteriores siguen pasando.
- Toda entrada inválida termina con código distinto de 0.
- Un error nunca deja JSON parcial en stdout.
- Los mensajes incluyen posición y causa comprensible.
- Entradas vacías, profundas o demasiado grandes fallan de forma controlada.
- El README explica cómo construir, ejecutar y probar el proyecto, además de sus límites.

## Criterios de aceptación

- Ninguna entrada inválida termina con código 0.
- stdout queda reservado para resultados válidos; los diagnósticos van a stderr.
- Entradas profundas o grandes fallan de forma controlada según tus límites documentados.
- Todos los contratos de las seis etapas pasan en una sola ejecución.

Ejecuta `shipcode test`. Cuando todo esté verde, has terminado un parser JSON desde cero: publica el repositorio y anota las decisiones de diseño en su README.
