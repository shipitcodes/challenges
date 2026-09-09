## Máquina Virtual de Pila (Stack VM Execution Loop)

La **Máquina Virtual (VM)** ejecuta el bytecode en un bucle continuo (_fetch-decode-execute_), manteniendo un puntero de instrucción (`IP`) y una pila de operandos (_operand stack_).

### Modelo mental: Bucle de ejecución de instrucciones

En cada ciclo:

1. Lee el byte en `code[IP++]` (instrucción actual).
2. Decodifica la instrucción:
   - Si es `OP_CONST`: lee el índice del operando, toma el valor del pool de constantes y haz `push` a la pila.
   - Si es `OP_ADD`: `b = pop()`, `a = pop()`, `push(a + b)`.
   - Si es `OP_JUMP`: suma el desplazamiento relativo a `IP`.
   - Si es `OP_JUMP_IF_FALSE`: consulta el tope de la pila; si es falso, ajusta `IP`.
3. El bucle se repite hasta encontrar la terminación del programa o un error en tiempo de ejecución.

### Tu objetivo en esta etapa

Implementar el bucle de ejecución de la máquina virtual de pila para `op: "stack-vm"`.

#### Formato de Entrada

```json
{
  "op": "stack-vm",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "stack-vm",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "stack-vm"` y `fixture`.
2. **Implementa la máquina de pila**:
   - Inicializa `stack = []`, `ip = 0`.
   - Bucle `while (ip < code.length)`: ejecuta la instrucción actual y avanza el IP.
3. **Emite la salida**: Escribe `{"capability":"stack-vm","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Ejecuta operaciones aritméticas y de salto en la pila.
- ✅ Gestiona el puntero de instrucción y el flujo de ejecución.
