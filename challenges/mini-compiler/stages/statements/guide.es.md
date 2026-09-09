## Sentencias, Asignaciones y Bloques

A diferencia de las expresiones (que evalúan a un valor), las **sentencias (statements)** ejecutan acciones y modifican el estado: declarar variables (`let x = 5;`), reasignar valores (`x = 10;`) o agrupar sentencias dentro de bloques delimitados por llaves (`{ ... }`).

### Modelo mental: Nodos de sentencia en el AST

- **Declaración (`LetStmt`)**: Introduce un nuevo identificador en el ámbito, opcionalmente con un tipo explícito y una expresión inicializadora.
- **Asignación (`AssignStmt`)**: Actualiza el valor de una variable existente.
- **Bloque (`BlockStmt`)**: Contiene una lista de sentencias delimitadas por `{` y `}`, estableciendo un nuevo nivel de ámbito léxico.

### Tu objetivo en esta etapa

Parsear declaraciones, asignaciones y bloques de código para `op: "statements"`.

#### Formato de Entrada

```json
{
  "op": "statements",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "statements",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "statements"` y `fixture`.
2. **Distingue tipos de sentencias**:
   - Si inicia con `let`: parsea identificador, tipo opcional y valor inicial terminado en `;`.
   - Si inicia con `{`: parsea lista de sentencias hasta encontrar `}`.
   - Si es un identificador seguido de `=`: parsea asignación terminada en `;`.
3. **Emite la salida**: Escribe `{"capability":"statements","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Parsea declaraciones `let` y asignaciones.
- ✅ Parsea bloques delimitados por llaves.
