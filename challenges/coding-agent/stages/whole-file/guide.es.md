## Lee un archivo del proyecto

Ahora recibirás llamadas válidas a `read_file`. Extrae `path` de los argumentos y lee el archivo completo. El directorio de trabajo es la carpeta desde la que se ejecuta el agente.

Antes de leer, comprueba en orden:

1. Si la ruta empieza con `/` o algún segmento separado por `/` es exactamente `..`, devuelve `error: path must stay inside the workspace: <path>`. También se rechaza `src/../a.txt`.
2. Si la ruta no corresponde a un archivo regular, devuelve `error: file not found: <path>`.

Usa la ruta original en los errores. Esta comprobación es textual y no protege contra enlaces simbólicos. Trabaja en una carpeta de prueba sin secretos.

## Numera el resultado

Lee texto UTF-8 sin convertir los finales de línea. Divide por `\n` y conserva los `\r`. Un salto final no añade una línea extra. Para un archivo vacío devuelve `(empty file)`.

Cada línea empieza con su número desde 1, dos puntos y un espacio, y termina en `\n`. Si el archivo contiene `uno\ndos`, el resultado es `1: uno\n2: dos\n`.

Envía ese texto como `content` del mensaje `tool`. El usuario solo debe ver la respuesta final del modelo.

> [!TIP] Cómo revisar el historial
>
> La prueba crea un archivo temporal. Busca las tres líneas numeradas en el último mensaje de la segunda petición.
>
> ```sh
> sh harness/run.sh <<'SCENARIO'
> printf 'first line\nsecond line\nthird line\n' > notes.txt
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_read_1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"notes.txt\"}"}}]},"finish_reason":"tool_calls"}]}
> JSON
> model-reply <<'JSON'
> {"choices":[{"index":0,"message":{"role":"assistant","content":"The file has three lines."},"finish_reason":"stop"}]}
> JSON
> agent "How many lines does notes.txt have?"
> model-requests messages 2
> SCENARIO
> ```
