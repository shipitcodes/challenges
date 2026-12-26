## Escribe un archivo completo

Si `function.name` es `write_file`, el modelo quiere guardar el contenido completo de un archivo. Por ejemplo:

```json
{ "path": "docs/note.txt", "content": "Hola" }
```

La primera vez debes crear la carpeta `docs` y el archivo. Si repites la llamada con `content` igual a `""`, el archivo debe quedar vacío.

## Qué hace `write_file`

Argumentos: `path` y `content`, ambos cadenas. Aplica estas reglas en orden:

1. Si la ruta se rechaza con la misma regla de `read_file` (empieza con `/` o tiene un segmento `..`), el resultado es `error: path must stay inside the workspace: <path>` y no se escribe nada.
2. Crea los directorios intermedios que falten (`src/utils/` para `src/utils/math_utils.py`).
3. Escribe `content` **exactamente**: en UTF-8, sin convertir finales de línea y sin añadir un salto final. Si el archivo existía, su contenido anterior desaparece por completo.
4. El resultado es `File written: <path>`.

Si la escritura falla por otra razón del sistema (por ejemplo, la ruta es un directorio existente), devuelve un resultado que empiece con `error: cannot write <path>`. Las pruebas no revisan ese caso, pero tu agente no debe terminar con una excepción.

Devuelve el resultado en el mensaje `tool` con el id de la llamada.

> [!TIP] Si el contenido tiene un byte extra
>
> Comprueba que la operación de [escritura](ref:fs "Manejo de archivos y rutas") no agregue un salto final. Para `Hola`, `wc -c < docs/note.txt` debe mostrar `4` dentro del escenario.
