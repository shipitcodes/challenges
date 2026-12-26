## Cambia solo el fragmento indicado

Si un archivo tiene dos líneas iguales, ¿cuál deberías modificar? Con `patch_file` el agente pide más contexto en lugar de adivinar. El modelo debe copiar suficiente texto para identificar una sola coincidencia, sin incluir los números de línea que añadió `read_file`.

## Qué hace `patch_file`

Argumentos: `path`, `old_str` y `new_str`, los tres cadenas. Aplica estas reglas en orden:

1. Ruta rechazada (empieza con `/` o tiene un segmento `..`) → `error: path must stay inside the workspace: <path>`.
2. No existe un archivo regular en esa ruta → `error: file not found: <path>`.
3. `old_str` vacío → `error: old_str must not be empty`.
4. Lee el archivo como UTF-8, sin convertir finales de línea, y cuenta las apariciones de `old_str` sin solapamiento, de izquierda a derecha (lo que hacen `str.count` en Python o `split` en TypeScript):
   - 0 → `error: old_str not found in <path>`.
   - más de 1 → `error: old_str matches <n> times in <path>; add surrounding lines to make it unique`.
5. Exactamente 1 → sustituye esa aparición por `new_str` **literalmente**, escribe el archivo y responde `File patched: <path>`.

En todos los casos de error el archivo queda intacto. `new_str` puede estar vacío: así se borra un fragmento. El resto del archivo, incluidos los `\r\n`, se conserva byte a byte.

## Prueba una coincidencia ambigua

Con el texto `rojo azul rojo`, buscar `rojo` produce dos coincidencias. Busca `azul rojo` y reemplázalo por `verde`. Ahora el archivo debe contener `rojo verde`.

> [!TIP] Si cambia un signo de dólar
>
> En TypeScript, algunos métodos de reemplazo interpretan `$&` como el texto encontrado. El contenido de `new_str` debe conservarse literalmente, incluso cuando contiene `$&`.
