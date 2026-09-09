## Emisión de Diagnósticos Estructurados

Cuando ocurre un error (sintáctico, de tipos o de flujo), el compilador no debe colapsar con un fallo inesperado, sino emitir diagnósticos estructurados y ordenados que incluyan la línea, la columna, el mensaje descriptivo y el contexto del código.

### Modelo mental: Diagnósticos con contexto de span

- Cada error contiene: `line`, `column`, `message` y la etiqueta de la fase donde se detectó (`lexer`, `parser`, `typecheck`).
- Los errores se ordenan por número de línea y columna ascendente.
- El compilador puede recopilar múltiples errores independientes antes de detenerse.

### Tu objetivo en esta etapa

Emitir diagnósticos legibles y estructurados para `op: "diagnostics"`.

#### Formato de Entrada

```json
{
  "op": "diagnostics",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "diagnostics",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "diagnostics"` y `fixture`.
2. **Formatea diagnósticos**: Asocia cada mensaje con su línea y columna exactas.
3. **Ordena los diagnósticos**: Ordena por posición geográfica en el código fuente.
4. **Emite la salida**: Escribe `{"capability":"diagnostics","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Asocia errores con coordenadas exactas de línea y columna.
- ✅ Ordena diagnósticos de manera determinista.
