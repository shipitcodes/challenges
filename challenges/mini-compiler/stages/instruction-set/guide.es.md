## Arquitectura de Bytecode (Instruction Set Architecture - ISA)

Para ejecutar el código compilado en una Máquina Virtual de pila, se define un conjunto de instrucciones de bytecode con opcodes compactos y una tabla de constantes (_constant pool_).

### Modelo mental: Instrucciones basadas en pila

- **Literales y Constantes**:
  - `OP_CONST <index>`: Carga la constante del índice a la cima de la pila.
- **Aritmética y Lógica**:
  - `OP_ADD`, `OP_SUB`, `OP_MUL`, `OP_DIV`: Desapilan los dos operandos superiores, aplican la operación y apilan el resultado.
  - `OP_EQUAL`, `OP_LESS`, `OP_GREATER`: Comparaciones.
- **Variables**:
  - `OP_GET_LOCAL <slot>`, `OP_SET_LOCAL <slot>`: Leen o escriben variables locales por índice de ranura.
- **Control**:
  - `OP_JUMP <offset>`, `OP_JUMP_IF_FALSE <offset>`, `OP_CALL`, `OP_RETURN`.

### Tu objetivo en esta etapa

Definir y codificar las instrucciones del bytecode para `op: "instruction-set"`.

#### Formato de Entrada

```json
{
  "op": "instruction-set",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "instruction-set",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "instruction-set"` y `fixture`.
2. **Define los opcodes**: Establece constantes numéricas para cada instrucción de bytecode.
3. **Define el pool de constantes**: Estructura para almacenar literales numéricos o cadenas referenciadas por índice.
4. **Emite la salida**: Escribe `{"capability":"instruction-set","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Define el conjunto de instrucciones para la máquina virtual de pila.
- ✅ Codifica operandos e índices del pool de constantes.
