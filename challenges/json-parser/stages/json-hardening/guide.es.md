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

## Criterios de aceptación

- Ninguna entrada inválida termina con código 0.
- stdout queda reservado para resultados válidos; los diagnósticos van a stderr.
- Entradas profundas o grandes fallan de forma controlada según tus límites documentados.
- Todos los contratos de las seis etapas pasan en una sola ejecución.

Ejecuta `shipcode test`. Cuando todo esté verde, has terminado un parser JSON desde cero: publica el repositorio y anota las decisiones de diseño en su README.
