## El protocolo de herramientas en agentes de código

Cuando un modelo de lenguaje decide invocar una herramienta, emite una estructura como `{"tool": "read_file", "args": {"path": "notes.txt"}}`. El runtime del agente debe recibir esa llamada, verificar los parámetros, ejecutar la acción contra el workspace y devolver un resultado estructurado llamado **observación**.

### Fallos de ejecución vs fallos de protocolo

Existe una diferencia arquitectónica fundamental entre dos tipos de errores:

1. **Fallo de protocolo (irrecuperable):** La solicitud tiene JSON mal formado o invoca una herramienta inexistente (como `drop_database`). Esto viola el protocolo y el proceso debe terminar con código de error `1`.
2. **Fallo de ejecución de herramienta (recuperable):** La herramienta solicitada existe (`read_file` o `patch_file`), pero el archivo no se encuentra o el parche es inválido. En un agente real, ¡esto no debe tumbar el proceso! El agente devuelve una observación con `"status": "error"` y un código de error determinista para que el modelo pueda leerlo en su siguiente turno y corregir su acción.

Códigos de error de ejecución estándar:

- `"file_not_found"`: cuando el archivo consultado o a parchear no existe en el workspace.
- `"old_str_not_found"`: cuando el texto a sustituir no aparece en el archivo.
- `"ambiguous_match"`: cuando el texto a sustituir coincide más de una vez.

### El protocolo de entrada y salida

Entrada por stdin:

```json
{
  "op": "dispatch",
  "workspace": {
    "app.ts": "console.log('hi');\n"
  },
  "call": {
    "tool": "read_file",
    "args": { "path": "app.ts" }
  }
}
```

En caso de ejecución exitosa:

```json
{
  "observation": "1: console.log('hi');\n",
  "status": "ok",
  "tool": "read_file",
  "workspace": { "app.ts": "console.log('hi');\n" }
}
```

Observaciones estándar según la herramienta:

- `read_file`: la cadena con las líneas numeradas.
- `write_file`: `"File written: {path}"`.
- `patch_file`: `"File patched: {path}"`.

En caso de fallo dentro de la herramienta:

```json
{
  "error": "file_not_found",
  "status": "error",
  "tool": "read_file",
  "workspace": { "app.ts": "console.log('hi');\n" }
}
```

(con código de salida 0).

### Criterios de aceptación

- Despacha `read_file`, `write_file` y `patch_file` correctamente.
- Retorna fallos de herramientas como observaciones de error con salida 0.
- Rechaza herramientas desconocidas y JSON mal formado con código 1.
