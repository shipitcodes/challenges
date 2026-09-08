## Por qué los agentes de código usan parches quirúrgicos

Si un modelo de lenguaje intentara reescribir un archivo completo de 500 líneas para cambiar una sola condición, gastaría cientos de tokens y correría el riesgo de omitir métodos, alucinar importaciones o alterar la indentación.

Herramientas avanzadas como Claude Code, Aider y Cursor utilizan **edición quirúrgica por búsqueda y reemplazo** (`patch_file`). El agente proporciona `old_str` (el fragmento exacto que desea modificar) y `new_str` (la nueva versión). Para garantizar la integridad del código, el motor exige una regla de oro: `old_str` debe coincidir **exactamente una vez** en el archivo. Si no coincide ninguna vez o si coincide más de una vez (ambigüedad), el parche debe ser rechazado.

### El protocolo de entrada y salida

Tu programa recibe por stdin:

```json
{
  "op": "patch_file",
  "workspace": {
    "calc.py": "def add(a, b):\n    return a - b\n"
  },
  "path": "calc.py",
  "old_str": "    return a - b",
  "new_str": "    return a + b"
}
```

En caso de éxito, emite en stdout un JSON compacto con claves en orden alfabético:

```json
{
  "content": "def add(a, b):\n    return a + b\n",
  "path": "calc.py",
  "status": "ok"
}
```

Las claves son:

- `content`: el contenido completo actualizado del archivo tras aplicar el parche.
- `path`: la ruta del archivo parcheado.
- `status`: `"ok"`.

### Reglas de validación y fallos

1. El archivo `path` debe existir en `workspace`.
2. Cuenta las apariciones de `old_str` en el contenido del archivo:
   - Si la cuenta es `0`: emite mensaje con `error` en stderr y sal con código `1`.
   - Si la cuenta es mayor a `1`: emite mensaje con `error` en stderr y sal con código `1` (evita editar en el lugar equivocado).
3. Si el JSON es inválido o la operación es desconocida, termina con código `1`.

### Criterios de aceptación

- Sustituye exactamente la única ocurrencia de `old_str` por `new_str`.
- Mantiene intacta la indentación y los saltos de línea del resto del archivo.
- Rechaza coincidencias inexistentes y múltiples coincidencias ambiguas con código 1.
