## Análisis Léxico: Escáner y Tokens con Posiciones

La primera fase de un compilador es el **analizador léxico (lexer o scanner)**, que convierte una secuencia de caracteres en una lista de tokens clasificados, registrando su ubicación (línea y columna) para diagnósticos precisos.

### Modelo mental: Clasificación de caracteres y spans

- **Tokens soportados**: Identificadores (nombres de variables y funciones), palabras reservadas (`let`, `if`, `else`, `while`, `fn`, `return`), literales numéricos, operadores (`+`, `-`, `*`, `/`, `=`, `==`, `!=`, `<`, `>`) y delimitadores (`(`, `)`, `{`, `}`, `;`, `,`).
- **Span de posición**: Cada token registra `[linea, columna, longitud]` para que el compilador pueda señalar exactamente dónde ocurrió un error.
- **Espacios y comentarios**: Se ignoran los espacios en blanco y los comentarios de línea sin generar tokens.

### Tu objetivo en esta etapa

Procesar `op: "tokens"`, escaneando el código fuente y generando la secuencia de tokens con posiciones exactas.

#### Formato de Entrada

```json
{
  "op": "tokens",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "tokens",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "tokens"` y `fixture`.
2. **Implementa el escáner**:
   - Itera por los caracteres manteniendo contadores de línea y columna.
   - Reconoce palabras clave y símbolos especiales.
   - Construye tokens con tipo, valor literal y span de coordenadas.
3. **Emite la salida**: Escribe `{"capability":"tokens","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Clasifica identificadores, palabras reservadas, números y operadores.
- ✅ Asigna números de línea y columna precisos a cada token.
