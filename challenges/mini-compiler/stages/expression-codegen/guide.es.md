## Generación de Bytecode para Expresiones

El generador de código (_code generator_) recorre el AST de expresiones en orden posterior (_post-order_) para emitir secuencias de bytecode que evalúan los cálculos en la pila.

### Modelo mental: Traducción de AST a operaciones de pila

Para compilar `2 * (3 + 4)`:

1. Compila subexpresión izquierda: emite `OP_CONST 2`.
2. Compila subexpresión derecha (`3 + 4`):
   - Emite `OP_CONST 3`.
   - Emite `OP_CONST 4`.
   - Emite `OP_ADD` (en tiempo de ejecución sumará 3 y 4 dejando 7 en la pila).
3. Emite `OP_MUL` (multiplicará 2 y 7 dejando 14 en la pila).

### Tu objetivo en esta etapa

Generar bytecode para expresiones aritméticas y lógicas en `op: "expression-codegen"`.

#### Formato de Entrada

```json
{
  "op": "expression-codegen",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "expression-codegen",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "expression-codegen"` y `fixture`.
2. **Generación recursiva**:
   - Para literales: agrega al pool de constantes y emite `OP_CONST`.
   - Para expresiones binarias: compila operando izquierdo, compila operando derecho y emite el opcode de la operación.
3. **Emite la salida**: Escribe `{"capability":"expression-codegen","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Traduce expresiones AST a secuencias de bytecode de pila.
- ✅ Conserva el orden de evaluación correcto.
