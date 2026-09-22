## Respuesta HTTP mínima

En esta etapa construirás una respuesta HTTP/1.1 completa a partir de sus componentes básicos: código de estado, cabeceras y cuerpo. Aprenderás cómo viaja una respuesta HTTP a través de la red como texto sin formato.

### Modelo mental: La anatomía de una respuesta HTTP

Una respuesta HTTP no es un objeto mágico; es una secuencia de texto estructurada en tres partes separadas por saltos de línea especiales llamados **CRLF** (`\r\n`):

```text
HTTP/1.1 <código> <razón>
          <-- Línea de estado
<Nombre-Cabecera>: <valor>
         <-- Cabeceras
Content-Length: <longitud_en_bytes>
 <-- Longitud obligatoria

                                   <-- Línea vacía obligatoria (separador)
<cuerpo_del_mensaje>                   <-- Cuerpo (opcional)
```

### Tu objetivo en esta etapa

Tu programa debe leer por **stdin** un objeto JSON con la operación `"respond"` y generar por **stdout** un JSON compacto con la respuesta HTTP cruda en el campo `"raw"`.

#### Formato de Entrada

```json
{
  "op": "respond",
  "status": 200,
  "body": "hello",
  "headers": { "Content-Type": "text/plain" }
}
```

- `op`: Debe ser exactamente `"respond"`.
- `status` (entero): El código de estado HTTP (ej. 200, 404).
- `body` (cadena): El contenido del cuerpo de la respuesta.
- `headers` (objeto): Pares clave-valor de cabeceras adicionales.

#### Formato de Salida

```json
{
  "raw": "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello"
}
```

### Qué debes hacer paso a paso

1. **Lee y valida la entrada**: Parsea el JSON de stdin. Si el JSON es inválido o si `op` no es `"respond"`, emite un mensaje con la palabra `error` en stderr y sal con código 1.
2. **Mapea el código de estado a su frase estándar**: Si el código no está en la tabla de códigos soportados, reporta `error` en stderr y sal con código 1:
   - `200` -> `"OK"`
   - `201` -> `"Created"`
   - `204` -> `"No Content"`
   - `301` -> `"Moved Permanently"`
   - `302` -> `"Found"`
   - `400` -> `"Bad Request"`
   - `403` -> `"Forbidden"`
   - `404` -> `"Not Found"`
   - `405` -> `"Method Not Allowed"`
   - `500` -> `"Internal Server Error"`
   - `503` -> `"Service Unavailable"`
3. **Calcula `Content-Length` en bytes**: Calcula la longitud en **bytes UTF-8** del cuerpo (`body`). ¡Cuidado! Caracteres con tilde o emojis ocupan más de 1 byte (por ejemplo, `¡Éxito!` tiene 7 caracteres pero 9 bytes).
4. **Arma las cabeceras**:
   - Incluye las cabeceras recibidas en `headers`.
   - Agrega `Content-Length: <bytes>`.
   - Si `headers` no incluye explícitamente la cabecera `Connection`, añade por defecto `Connection: close`.
5. **Ensambla el mensaje crudo**:
   - Línea de estado: `HTTP/1.1 <status> <razón>\r\n`
   - Cabeceras: cada una en su propia línea terminada en `\r\n`.
   - Una línea en blanco extra (`\r\n`) que separa cabeceras del cuerpo.
   - El contenido de `body`.
6. **Imprime el JSON resultante**: Emite `{"raw": "<texto_crudo>"}` en stdout seguido de un salto de línea.

### Errores comunes que debes evitar

- **Usar `\n` en lugar de `\r\n`**: El protocolo HTTP exige retornos de carro CRLF para delimitar líneas de control.
- **Medir caracteres en lugar de bytes**: Usar `body.length` en lenguajes como JavaScript o Python cuando hay caracteres especiales (como acentos) causará un `Content-Length` erróneo.
- **Olvidar la línea vacía final**: Siempre debe haber un doble CRLF (`\r\n\r\n`) antes del cuerpo, incluso si el cuerpo está vacío.

### Criterios de aceptación

- ✅ La línea de estado usa el protocolo HTTP/1.1 y la frase correspondiente al código.
- ✅ La cabecera `Content-Length` refleja los bytes exactos del cuerpo.
- ✅ Si no se especifica `Connection`, se agrega `Connection: close`.
- ✅ Códigos de estado desconocidos u operaciones inválidas emiten un diagnóstico con `error` en stderr y código de salida 1.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
