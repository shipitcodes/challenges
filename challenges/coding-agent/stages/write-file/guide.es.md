## Creación de archivos en el agente

Además de inspeccionar código existente, los agentes necesitan generar nuevos módulos, pruebas unitarias o archivos de configuración. La herramienta `write_file` toma una ruta relativa y el contenido completo del archivo, actualizando el estado del workspace de manera atómica.

### El protocolo de entrada y salida

Tu programa recibe por la entrada estándar:

```json
{
  "op": "write_file",
  "workspace": {
    "existing.py": "x = 10\n"
  },
  "path": "app.py",
  "content": "print('Hola agente')\n"
}
```

La salida estándar debe emitir un JSON compacto con las claves ordenadas alfabéticamente:

```json
{
  "path": "app.py",
  "status": "ok",
  "workspace": { "app.py": "print('Hola agente')\n", "existing.py": "x = 10\n" }
}
```

Las claves requeridas son:

- `path`: la ruta del archivo que se escribió.
- `status`: `"ok"`.
- `workspace`: el mapa actualizado del workspace con el nuevo contenido asignado a `path`.

### Casos de error

Si la ruta está vacía o no es una cadena válida, si la operación es desconocida o si el JSON es inválido:

- No escribas nada en la salida estándar.
- Emite un mensaje explicativo en la salida de error estándar que contenga la palabra `error`.
- Termina con código de salida `1`.

### Criterios de aceptación

- Inserta nuevos archivos en el mapa de archivos.
- Reemplaza el contenido de archivos que ya existían previamente.
- Preserva el resto de archivos intactos.
- Rechaza entradas inválidas con código de salida 1.
