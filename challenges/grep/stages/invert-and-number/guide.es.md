## Invertir Coincidencias (-v) y Numeración de Líneas (-n)

Dos modificadores clásicos de `grep` son:

- `-v` (invertir coincidencia): Selecciona todas las líneas que **no** contienen el patrón.
- `-n` (numerar líneas): Prefija cada línea coincidente con su número de línea 1-indexado (`"1:primera linea"`, `"2:segunda linea"`).

### Modelo mental: Composición de banderas

Las banderas pueden combinarse libremente (por ejemplo, `flags: ["v", "n"]`):

1. Se evalúa cada línea con su número de línea natural comenzando en 1 (`lineNum = 1, 2, ...`).
2. Se determina si la línea coincide o no.
3. Si la bandera `"v"` está activa, la condición se invierte: se seleccionan las líneas que **no** coinciden.
4. Si la bandera `"n"` está activa, la línea seleccionada se transforma en `"<lineNum>:<contenido>"`.

### Tu objetivo en esta etapa

Soportar las banderas `"v"` y `"n"` de forma individual o combinada.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "ok",
  "text": "ok\nfail\nok\n",
  "flags": ["v", "n"]
}
```

#### Formato de Salida

```json
{
  "matches": ["2:fail"],
  "exit": 0
}
```

### Qué debes hacer paso a paso

1. **Inspecciona las banderas activas**: Verifica la presencia de `"v"`, `"n"` e `"i"` en `flags`.
2. **Recorre las líneas con su índice**:
   - Usa un contador `lineNum = 1`.
   - Evalúa si la línea coincide con `pattern` (aplicando `"i"` si corresponde).
   - Determina si la línea debe ser seleccionada:
     - Sin `"v"`: `seleccionada = coincide`.
     - Con `"v"`: `seleccionada = !coincide`.
3. **Aplica formateo de número de línea**:
   - Si la línea fue seleccionada y `"n"` está presente: añade `lineNum + ":" + line` a `matches`.
   - Si la línea fue seleccionada y `"n"` no está presente: añade `line` a `matches`.
   - Incrementa `lineNum` en cada línea procesada.
4. **Calcula `exit` y emite salida**: `0` si hay elementos en `matches`, `1` si la lista está vacía.

### Criterios de aceptación

- ✅ La bandera `"v"` invierte el criterio de selección.
- ✅ La bandera `"n"` prefija con el número de línea 1-indexado (`"N:linea"`).
- ✅ La combinación de `"v"` y `"n"` funciona correctamente.
