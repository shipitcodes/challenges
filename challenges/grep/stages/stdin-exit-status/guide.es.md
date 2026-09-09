## Códigos de Salida Estándar de grep

En Unix, el código de salida de `grep` es fundamental para su uso en scripts:

- `0`: Se encontró al menos una coincidencia.
- `1`: La búsqueda se ejecutó correctamente pero no se encontró ninguna coincidencia.
- `2` (o código de error en el proceso): Entrada inválida, sintaxis corrupta o error irrecuperable.

### Modelo mental: Distinguir ausencia de coincidencias vs error real

Un resultado vacío (`matches: []`) **no** es un error del programa: es una búsqueda válida que concluyó sin hallazgos (`exit: 1`). Por el contrario, un JSON malformado o una operación no reconocida es un error real del sistema y debe provocar una salida con código de error y mensaje de diagnóstico.

### Tu objetivo en esta etapa

Afianzar el manejo de los códigos de salida estándar ante búsquedas sin resultados y ante entradas corruptas.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "x",
  "text": "a\nb\n"
}
```

#### Formato de Salida

```json
{
  "matches": [],
  "exit": 1
}
```

### Qué debes hacer paso a paso

1. **Valida la estructura de entrada**: Si el JSON no es válido, si `op` no es reconocido o faltan campos obligatorios, escribe un diagnóstico con la palabra `error` en stderr y sal con código de proceso distinto de cero.
2. **Ejecuta la búsqueda**: Procesa cada línea comparándola contra `pattern`.
3. **Determina `exit`**:
   - Si se encontraron coincidencias: `matches` contiene las líneas y `exit: 0`.
   - Si no hubo ninguna coincidencia: `matches: []` y `exit: 1`.
4. **Emite la salida**: Escribe el JSON resultante en stdout.

### Criterios de aceptación

- ✅ Devuelve `exit: 1` con lista vacía ante búsquedas sin coincidencias.
- ✅ Termina con código de salida distinto de cero y `error` en stderr ante entradas inválidas.
