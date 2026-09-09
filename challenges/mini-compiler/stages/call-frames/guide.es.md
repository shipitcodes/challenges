## Marcos de Llamada (Call Frames y Pila de Llamadas)

Para soportar llamadas a funciones y recursión, la VM mantiene una **Pila de Marcos de Llamada (Call Stack)**. Cada marco (_CallFrame_) aísla las variables locales de la función invocada y recuerda la dirección de retorno a la que debe volver el IP cuando la función termine.

### Modelo mental: Estructura de un CallFrame

Un `CallFrame` almacena:

- Referencia a la función o chunk en ejecución.
- Puntero de instrucción propio (`ip`).
- Puntero base a la pila (`slots`): índice en la pila de operandos a partir del cual residen los parámetros y variables locales de este marco.
  Al ejecutar `OP_CALL`:
- Se apila un nuevo `CallFrame`.
  Al ejecutar `OP_RETURN`:
- Se extrae el valor retornado, se destruye el `CallFrame` actual y se restaura el `ip` del llamador en el marco anterior.

### Tu objetivo en esta etapa

Implementar la pila de marcos de llamada para soportar llamadas a funciones para `op: "call-frames"`.

#### Formato de Entrada

```json
{
  "op": "call-frames",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "call-frames",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "call-frames"` y `fixture`.
2. **Implementa la estructura CallFrame**:
   - Soporta anidamiento e invocaciones recursivas.
   - Restaura el marco previo al retornar.
3. **Emite la salida**: Escribe `{"capability":"call-frames","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Aísla variables locales por marco de llamada.
- ✅ Restaura direcciones de retorno y valores devueltos limpiamente.
