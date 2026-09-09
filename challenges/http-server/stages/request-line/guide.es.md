## Línea de petición (Request Line)

La primera línea de toda petición HTTP contiene la intención del cliente: qué acción quiere realizar, sobre qué recurso y bajo qué versión del protocolo. En esta etapa aprenderás a descomponerla y validarla estrictamente.

### Modelo mental: Los tres elementos de la línea de petición

La línea de petición siempre tiene exactamente 3 componentes separados por espacios individuales:

```text
GET /index.html?lang=es HTTP/1.1
 │         │               │
 │         │               └── 3. Versión del protocolo (ej. HTTP/1.1)
 │         └────────────────── 2. Target / Ruta del recurso
 └──────────────────────────── 1. Método HTTP (ej. GET, POST, PUT, DELETE)
```

### Tu objetivo en esta etapa

Leer por **stdin** un objeto JSON con la operación `"parse-request-line"` y extraer los campos `method`, `target` y `version`.

#### Formato de Entrada

```json
{
  "op": "parse-request-line",
  "line": "GET /hello?x=1 HTTP/1.1"
}
```

#### Formato de Salida

```json
{
  "method": "GET",
  "target": "/hello?x=1",
  "version": "HTTP/1.1"
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación básica**: Parsea el JSON. Si `line` no existe, es una cadena vacía o `op` no es `"parse-request-line"`, emite `error` en stderr y sal con código 1.
2. **Divide por espacios individuales**:
   - Divide `line` usando el espacio simple `" "`.
   - **Regla estricta**: Debe haber **exactamente 3 partes**.
   - Si hay menos de 3 partes (ej. `"GET /"`) o más de 3 partes (ej. `"GET / HTTP/1.1 EXTRA"`), la sintaxis es inválida: escribe un mensaje con `error` en stderr y sal con código 1.
3. **Asigna los componentes**:
   - `method`: La primera parte (ej. `"GET"`, `"POST"`, `"DELETE"`, etc.).
   - `target`: La segunda parte (ej. `"/hello?x=1"`, `"*"`).
   - `version`: La tercera parte (ej. `"HTTP/1.1"`, `"HTTP/1.0"`, `"HTTP/2.0"`).
4. **Emite la salida**: Serializa el resultado como un JSON compacto en stdout terminado en salto de línea.

### Errores comunes que debes evitar

- **Usar `split(/\s+/)` sin control**: Si usas expresiones regulares para ignorar espacios múltiples, podrías aceptar erróneamente líneas con espacios dobles o datos extra que el estándar prohíbe.
- **Ignorar parámetros de consulta o caracteres URL**: El `target` debe conservarse íntegro, incluyendo signos de interrogación `?`, parámetros codificados en porcentaje `%20`, etc.

### Criterios de aceptación

- ✅ Extrae correctamente método, target y versión para métodos comunes (GET, POST, PUT, DELETE, HEAD, OPTIONS, PATCH, PURGE).
- ✅ Respeta targets con parámetros de consulta y codificación URL.
- ✅ Rechaza líneas con menos o más de 3 elementos con código de salida 1 y `error` en stderr.
