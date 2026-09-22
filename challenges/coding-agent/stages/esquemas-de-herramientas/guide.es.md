## Cómo sabe el modelo qué herramientas existen

Un modelo de lenguaje no puede adivinar qué funciones programaste en tu aplicación. Para que el modelo pueda invocar una herramienta, debes enviarle una descripción estructurada usando el estándar **JSON Schema**.

En la API de OpenRouter y OpenAI, las herramientas se envían dentro de un arreglo llamado `tools`, donde cada herramienta tiene la forma:

```json
{
  "type": "function",
  "function": {
    "name": "nombre_de_la_herramienta",
    "description": "Explicación clara de qué hace la herramienta",
    "parameters": {
      "type": "object",
      "properties": {
        "parametro_1": { "type": "string", "description": "Para qué sirve" }
      },
      "required": ["parametro_1"]
    }
  }
}
```

Al ver esta descripción, el modelo aprende los nombres de los parámetros y qué tipos de datos debe generar cuando decide usar la herramienta.

### El protocolo de entrada y salida

Tu programa leerá por stdin un objeto JSON solicitando el esquema de una herramienta:

```json
{
  "op": "tool_schema",
  "tool": "read_file"
}
```

Y emitirá en stdout el JSON compacto ordenado alfabéticamente con la declaración de la función solicitada.

#### 1. `read_file`

- `name`: `"read_file"`
- `description`: `"Lee el contenido de un archivo con numeración de líneas y soporte de rangos."`
- `parameters.properties`:
  - `path`: `{"type": "string", "description": "Ruta relativa del archivo"}`
  - `start_line`: `{"type": "integer", "description": "Línea inicial inclusiva (1-indexada)"}`
  - `end_line`: `{"type": "integer", "description": "Línea final inclusiva (1-indexada)"}`
- `parameters.required`: `["path"]`

#### 2. `write_file`

- `name`: `"write_file"`
- `description`: `"Crea o sobreescribe un archivo en el espacio de trabajo."`
- `parameters.properties`:
  - `path`: `{"type": "string", "description": "Ruta relativa del archivo a crear o sobreescribir"}`
  - `content`: `{"type": "string", "description": "Contenido completo a escribir en el archivo"}`
- `parameters.required`: `["content", "path"]`

#### 3. `patch_file`

- `name`: `"patch_file"`
- `description`: `"Aplica una edición quirúrgica sustituyendo una ocurrencia única de texto."`
- `parameters.properties`:
  - `path`: `{"type": "string", "description": "Ruta relativa del archivo a editar"}`
  - `old_str`: `{"type": "string", "description": "Texto exacto a buscar y reemplazar (debe ser único)"}`
  - `new_str`: `{"type": "string", "description": "Nuevo texto de reemplazo"}`
- `parameters.required`: `["new_str", "old_str", "path"]`

### Casos de error

Si la herramienta solicitada no es una de las tres anteriores, si la operación no es `"tool_schema"` o si el JSON es inválido:

- Escribe un mensaje con `error` en stderr y termina con código de salida `1`.

### Criterios de aceptación

- Devuelve esquemas conformes a la especificación estándar de funciones.
- Las propiedades y requerimientos corresponden exactamente a cada herramienta.
- Rechaza herramientas desconocidas y JSON mal formado con código 1.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
