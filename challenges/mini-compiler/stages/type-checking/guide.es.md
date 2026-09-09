## Comprobación Semántica de Tipos (Type Checking)

El comprobador de tipos valida que los tipos de las expresiones sean compatibles antes de la compilación, impidiendo errores como sumar un entero con un booleano o asignar un valor incorrecto a una variable.

### Modelo mental: Reglas de inferencia y compatibilidad

- **Operadores aritméticos (`+`, `-`, `*`, `/`)**: Ambos operandos deben ser numéricos (`int`) y el resultado es `int`.
- **Operadores de comparación (`<`, `>`, `==`)**: Operan sobre tipos compatibles y su resultado es `bool`.
- **Asignaciones**: El tipo de la expresión debe coincidir con el tipo declarado de la variable.
- **Retorno de funciones**: La expresión de `return` debe coincidir con el tipo de retorno declarado en la firma de la función.

### Tu objetivo en esta etapa

Validar la coherencia de tipos estáticos en el AST para `op: "type-checking"`.

#### Formato de Entrada

```json
{
  "op": "type-checking",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "type-checking",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "type-checking"` y `fixture`.
2. **Infiere y valida tipos recursivamente**:
   - Verifica compatibilidad de operandos en expresiones.
   - Verifica asignaciones y tipos de retorno de funciones.
3. **Emite la salida**: Escribe `{"capability":"type-checking","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Valida compatibilidad de tipos en operaciones y asignaciones.
- ✅ Comprueba coherencia entre firmas de funciones y sus retornos.
