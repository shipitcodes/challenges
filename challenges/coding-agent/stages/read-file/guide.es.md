## Selecciona solo las líneas solicitadas

Si el modelo necesita dos líneas de un archivo largo, puedes ahorrarle el resto. Añade a `read_file` los enteros opcionales `start_line` y `end_line`. Los dos extremos están incluidos y la numeración empieza en 1.

Para un archivo con `uno\ndos\ntres\n`, pedir de la línea 2 a la 3 devuelve `2: dos\n3: tres\n`.

## Valida el rango en orden

Conserva las comprobaciones de ruta, archivo y archivo vacío. Si hay líneas:

1. Si falta `start_line`, empieza en 1. Si es menor que 1, devuelve `error: invalid line range`.
2. Si el inicio supera el total, devuelve `error: start_line <start> is past the last line (<total>)`.
3. Si falta `end_line`, termina en la última línea. Si el final es menor que el inicio, devuelve `error: invalid line range`.
4. Si el final supera el total, recórtalo a la última línea.

Envía el resultado con el identificador de la llamada, igual que en la lectura completa.

> [!TIP] Si falta la última línea
>
> Prueba con `start_line` y `end_line` iguales a 2. Debes obtener una sola línea con el prefijo `2: `. Revisa si tu operación de corte excluye el extremo final.

> [!TIP] Repaso de la llamada y la lectura completa
>
> Si `choices[0].message.tool_calls` contiene llamadas, conserva el mensaje `assistant` completo. Lee `function.name` y decodifica `function.arguments` como objeto JSON. Añade el resultado a `messages` con `role` igual a `tool`, `tool_call_id` igual al `id` recibido y `content` con el resultado o error. Repite la petición con `model`, `tools` y todo el historial. Imprime solo la respuesta final.
>
> Ahora recibirás llamadas válidas a `read_file`. Extrae `path` de los argumentos y lee el archivo completo. El directorio de trabajo es la carpeta desde la que se ejecuta el agente.
>
> Antes de leer, comprueba en orden:
>
> 1. Si la ruta empieza con `/` o algún segmento separado por `/` es exactamente `..`, devuelve `error: path must stay inside the workspace: <path>`. También se rechaza `src/../a.txt`.
> 2. Si la ruta no corresponde a un archivo regular, devuelve `error: file not found: <path>`.
>
> Usa la ruta original en los errores. Esta comprobación es textual y no protege contra enlaces simbólicos. Trabaja en una carpeta de prueba sin secretos.
>
> **Numera el resultado**
>
> Lee texto UTF-8 sin convertir los finales de línea. Divide por `\n` y conserva los `\r`. Un salto final no añade una línea extra. Para un archivo vacío devuelve `(empty file)`.
>
> Cada línea empieza con su número desde 1, dos puntos y un espacio, y termina en `\n`. Si el archivo contiene `uno\ndos`, el resultado es `1: uno\n2: dos\n`.
>
> Envía ese texto como `content` del mensaje `tool`. El usuario solo debe ver la respuesta final del modelo.
