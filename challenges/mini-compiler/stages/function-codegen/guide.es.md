## Compilación de Funciones (Chunks, Locales y Call/Return)

Cada función se compila en un bloque de código independiente (**Chunk** o función compilada) que contiene su propio bytecode, su tabla de constantes y el conteo de ranuras (_slots_) requeridas para sus variables locales.

### Modelo mental: Mapeo de variables a ranuras de pila

- Los parámetros y variables locales de una función se asignan a índices enteros fijos (`slot 0`, `slot 1`, etc.).
- Las lecturas y escrituras se traducen directamente a `OP_GET_LOCAL <slot>` y `OP_SET_LOCAL <slot>`.
- La invocación compila los argumentos en la pila y emite `OP_CALL <arity>`.
- La finalización emite `OP_RETURN`.

### Tu objetivo en esta etapa

Compilar funciones a chunks con gestión de variables locales para `op: "function-codegen"`.

#### Formato de Entrada

```json
{
  "op": "function-codegen",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "function-codegen",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "function-codegen"` y `fixture`.
2. **Asigna slots de locales**: Mapea identificadores a índices de ranura en la pila.
3. **Genera chunk de función**: Compila el cuerpo, parámetros y emite `OP_RETURN`.
4. **Emite la salida**: Escribe `{"capability":"function-codegen","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Asigna ranuras locales consecutivas a parámetros y variables locales.
- ✅ Emite opcodes `OP_CALL` y `OP_RETURN`.
