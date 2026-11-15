## Por qué los agentes editan con parches

Tu agente ya lee y escribe archivos. Reescribir un archivo de 500 líneas para cambiar una condición gasta tokens y arriesga todo lo demás: el modelo puede olvidar una función o cambiar la indentación. Por eso los agentes de código usan **búsqueda y reemplazo exacto**: el modelo copia el fragmento que quiere cambiar (`old_str`) y propone su reemplazo (`new_str`). La regla de oro: `old_str` debe aparecer **exactamente una vez**. Si no aparece o aparece varias veces, el parche se rechaza y el modelo recibe un mensaje que le explica cómo corregirlo.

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

## Ejemplo completo

```sh
printf 'def add(a, b):\n    return a - b\n\n\ndef multiply(a, b):\n    return a * b\n' > calc.py
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_p","type":"function","function":{"name":"patch_file","arguments":"{\"path\":\"calc.py\",\"old_str\":\"(a, b):\",\"new_str\":\"(x, y):\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"I need more context."},"finish_reason":"stop"}]}
JSON
agent "Rename the parameters"
model-requests messages 2
```

`(a, b):` aparece en las dos funciones, así que el parche se rechaza. La última línea de la salida es:

```text
  {"role":"tool","tool_call_id":"call_p","content":"error: old_str matches 2 times in calc.py; add surrounding lines to make it unique"}
```

Con `old_str` igual a `return a - b` y `new_str` igual a `return a + b`, el resultado sería `File patched: calc.py` y `cat calc.py` mostraría la función corregida.

## Reemplazo literal: cuidado con `$`

En TypeScript, `texto.replace(viejo, nuevo)` interpreta patrones especiales dentro de `nuevo`: `$&` se convierte en el texto encontrado y `$$` en un solo `$` ([reglas de String.replace](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/replace#specifying_a_string_as_the_replacement "Patrones especiales como $$ y $& dentro de la cadena de reemplazo")). Un script de shell con `$$` o `$1` saldría corrompido. Usa una función como reemplazo o corta y concatena con la posición de la coincidencia. En Python, `str.replace(viejo, nuevo, 1)` ya es literal.

## Pistas de implementación

- Reutiliza la comprobación de rutas y de archivo regular de `read_file`.
- Python: lee y escribe con `newline=""`. Sin eso, un archivo con `\r\n` se guardaría con `\n` en todas sus líneas, aunque solo cambiaras una palabra.
- TypeScript: `texto.split(viejo).length - 1` cuenta apariciones sin solapamiento; `indexOf` da la posición para cortar.
- Cuenta antes de escribir: nunca escribas el archivo si vas a responder con un error.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/patch.sh` y ejecuta `sh harness/run.sh < /tmp/patch.sh`. Añade `cat calc.py` al final para ver que el archivo no cambió. Prueba `old_str` inexistentes, vacíos y con saltos de línea (`"old_str":"def multiply(a, b):\n    return a * b\n"` dentro de `arguments`). Para ver los `\r`, usa `tr '\015' '#' < archivo`. Luego ejecuta `shipcode test`.

## Si una prueba falla

- `inserts-replacement-literally` muestra el texto viejo donde debía ir `$&`, o un solo `$` en lugar de `$$`: tu reemplazo no es literal.
- `preserves-crlf-line-endings` muestra líneas sin `#`: perdiste los `\r` al leer o al escribir.
- `reports-ambiguous-match` dice `1 times` o aplica el cambio: contaste solo la primera aparición.
- El archivo cambió en un caso de error: escribe solo cuando hay exactamente una coincidencia.
- `../settings.py` cambió a `xyz`: falta la comprobación de rutas.

## Criterios de aceptación

- Reemplaza la única coincidencia y responde `File patched: <path>`.
- Reemplaza bloques de varias líneas.
- Borra el fragmento cuando `new_str` está vacío.
- Inserta `new_str` literalmente, incluidos `$1`, `$$` y `$&`.
- Conserva los finales `\r\n` del resto del archivo.
- Informa `error: old_str not found in <path>` y no toca el archivo.
- Informa cuántas veces aparece un `old_str` ambiguo y no toca el archivo.
- Informa `error: file not found: <path>`.
- Rechaza `old_str` vacío.
- No modifica archivos fuera del workspace.
