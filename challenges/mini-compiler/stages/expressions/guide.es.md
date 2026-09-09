## Parseo de Expresiones (Precedencia y Asociatividad)

Las expresiones combinan operadores con distintas prioridades matemáticas (por ejemplo, la multiplicación tiene mayor precedencia que la suma: `1 + 2 * 3` debe agruparse como `1 + (2 * 3)`). Se utiliza un parser descendente por precedencia (**Pratt parser** o _precedence climbing_).

### Modelo mental: Árbol de Sintaxis Abstracta (AST) de expresiones

- **Precedencias**:
  1. Comparaciones (`==`, `!=`, `<`, `>`): precedencia baja.
  2. Adición y sustracción (`+`, `-`): precedencia media.
  3. Multiplicación y división (`*`, `/`): precedencia alta.
  4. Operadores unarios (`-`, `!`): precedencia más alta.
- **Asociatividad**: Los operadores binarios se asocian por la izquierda ($a - b - c equiv (a - b) - c$).
- **Paréntesis**: Permiten anular la precedencia natural (`(1 + 2) * 3`).

### Tu objetivo en esta etapa

Construir nodos AST de expresiones binarias y unarias respetando precedencia en `op: "expressions"`.

#### Formato de Entrada

```json
{
  "op": "expressions",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "expressions",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "expressions"` y `fixture`.
2. **Implementa el algoritmo de precedencia**:
   - Parsea átomos primarios (literales, identificadores, expresiones entre paréntesis).
   - Consume operadores binarios de acuerdo con su nivel de precedencia.
3. **Construye el AST**: Genera nodos jerárquicos `BinaryExpr { left, op, right }`.
4. **Emite la salida**: Escribe `{"capability":"expressions","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Respeta la precedencia de operadores aritméticos y relacionales.
- ✅ Agrupa operaciones binarias con asociatividad por la izquierda.
