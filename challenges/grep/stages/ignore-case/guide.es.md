## Modificador de Búsqueda: Búsqueda Insensible a Mayúsculas (-i)

La bandera `-i` permite realizar búsquedas sin distinguir mayúsculas de minúsculas, de modo que `"error"` coincida con `"Error"`, `"ERROR"` o `"eRrOr"`.

### Modelo mental: Comparación normalizada

Para hacer una búsqueda insensible a mayúsculas:

- Se convierten tanto el patrón como cada línea a **minúsculas** antes de comparar:
  `line.toLowerCase().includes(pattern.toLowerCase())`
- **Importante**: La línea devuelta en `matches` debe conservar su texto y mayúsculas/minúsculas **originales** sin alterar.

### Tu objetivo en esta etapa

Soportar el campo opcional `flags: ["i"]` en la entrada JSON.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "error",
  "text": "OK\nError 42\n",
  "flags": ["i"]
}
```

#### Formato de Salida

```json
{
  "matches": ["Error 42"],
  "exit": 0
}
```

### Qué debes hacer paso a paso

1. **Detecta la bandera `i`**: Revisa si el arreglo `flags` contiene la cadena `"i"`.
2. **Aplica la normalización condicional**:
   - Si `flags` contiene `"i"`: compara `line.toLowerCase()` contra `pattern.toLowerCase()`.
   - Si no contiene `"i"`: realiza la comparación sensible a mayúsculas habitual.
3. **Preserva el contenido original**: Si la línea coincide, agrega la versión original (no la minúscula) a `matches`.
4. **Emite la salida**: Escribe el resultado con `matches` y `exit` en stdout.

### Criterios de aceptación

- ✅ Coincide independientemente del caso cuando `"i"` está presente en `flags`.
- ✅ Mantiene la sensibilidad a mayúsculas cuando `"i"` no está presente.
- ✅ Devuelve las líneas originales intactas en `matches`.
